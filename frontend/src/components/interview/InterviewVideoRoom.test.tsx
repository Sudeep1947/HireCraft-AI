import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InterviewVideoRoom } from "./InterviewVideoRoom";

vi.mock("../../api/interviewVideo", () => ({
  videoSignalingUrl: () => "ws://localhost:8000/api/v1/interview/int-1/video?token=test",
}));

vi.mock("../../api/interview", () => ({
  interviewApi: {
    getInterviewDetail: vi.fn().mockResolvedValue({
      candidate_name: "Test Candidate",
      candidate_email: "cand@example.com",
      job_title: "Engineer",
      application_id: null,
    }),
    getApplicationInterviews: vi.fn().mockResolvedValue(null),
    createScorecard: vi.fn(),
    addNotes: vi.fn(),
  },
}));

vi.mock("../../api/screening", () => ({
  getApplicationScreeningDetail: vi.fn().mockResolvedValue(null),
}));

// Lightweight fakes for WebRTC + WebSocket + MediaStream
class FakeTrack {
  id: string;
  kind: "audio" | "video";
  enabled = true;
  readyState: MediaStreamTrackState = "live";
  onmute: (() => void) | null = null;
  onunmute: (() => void) | null = null;
  onended: (() => void) | null = null;
  stop = vi.fn(() => {
    this.readyState = "ended";
  });

  constructor(kind: "audio" | "video", id: string) {
    this.kind = kind;
    this.id = id;
  }
}

class FakeMediaStream {
  tracks: FakeTrack[];
  constructor(tracks: FakeTrack[] = []) {
    this.tracks = [...tracks];
  }
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === "audio");
  }
  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === "video");
  }
  addTrack(t: FakeTrack) {
    this.tracks.push(t);
  }
}

let lastPeer: FakePeerConnection | null = null;
let lastSocket: FakeWebSocket | null = null;

class FakePeerConnection {
  senders: Array<{ track: FakeTrack | null; replaceTrack: ReturnType<typeof vi.fn> }> = [];
  transceivers: Array<{ sender: { track: FakeTrack | null; replaceTrack: ReturnType<typeof vi.fn> }; receiver: { track: FakeTrack }; direction: string }> = [];
  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  signalingState: RTCSignalingState = "stable";
  connectionState: RTCPeerConnectionState = "new";
  iceConnectionState: RTCIceConnectionState = "new";
  onicecandidate: ((e: { candidate: RTCIceCandidate | null }) => void) | null = null;
  ontrack: ((e: { track: FakeTrack }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;

  addTrack = vi.fn((track: FakeTrack) => {
    const sender = {
      track,
      replaceTrack: vi.fn(async (next: FakeTrack) => {
        sender.track = next;
      }),
    };
    this.senders.push(sender);
    return sender;
  });

  addTransceiver = vi.fn((kind: "audio" | "video", init?: { direction?: string }) => {
    const sender = {
      track: null as FakeTrack | null,
      replaceTrack: vi.fn(async (next: FakeTrack) => {
        sender.track = next;
      }),
    };
    this.senders.push(sender);
    const tr = {
      sender,
      receiver: { track: new FakeTrack(kind, `recv-${kind}`) },
      direction: init?.direction ?? "sendrecv",
    };
    this.transceivers.push(tr);
    return tr;
  });

  getSenders() {
    return this.senders;
  }

  getTransceivers() {
    return this.transceivers;
  }

  createOffer = vi.fn(async () => ({ type: "offer" as const, sdp: "v=0-offer" }));
  createAnswer = vi.fn(async () => ({ type: "answer" as const, sdp: "v=0-answer" }));
  setLocalDescription = vi.fn(async (desc: RTCSessionDescriptionInit) => {
    this.localDescription = desc;
    this.signalingState = desc.type === "offer" ? "have-local-offer" : "stable";
  });
  setRemoteDescription = vi.fn(async (desc: RTCSessionDescriptionInit) => {
    this.remoteDescription = desc;
    this.signalingState = desc.type === "offer" ? "have-remote-offer" : "stable";
  });
  addIceCandidate = vi.fn(async () => {});
  close = vi.fn(() => {
    this.connectionState = "closed";
  });

  constructor() {
    lastPeer = this;
  }
}

class FakeWebSocket {
  static OPEN = 1;
  readyState = 1;
  sent: Array<Record<string, unknown>> = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;

  constructor() {
    lastSocket = this;
    setTimeout(() => this.onopen?.(), 0);
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }
  close() {
    this.readyState = 3;
  }
}

describe("InterviewVideoRoom audio & signaling", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalPC = globalThis.RTCPeerConnection;
  const originalWS = globalThis.WebSocket;
  const originalMS = globalThis.MediaStream;
  const originalSD = globalThis.RTCSessionDescription;
  const originalIC = globalThis.RTCIceCandidate;

  beforeEach(() => {
    lastPeer = null;
    lastSocket = null;

    globalThis.MediaStream = FakeMediaStream as unknown as typeof MediaStream;
    globalThis.RTCPeerConnection = FakePeerConnection as unknown as typeof RTCPeerConnection;
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    globalThis.RTCSessionDescription = class {
      type: string;
      sdp: string;
      constructor(init: { type: string; sdp: string }) {
        this.type = init.type;
        this.sdp = init.sdp;
      }
    } as unknown as typeof RTCSessionDescription;
    globalThis.RTCIceCandidate = class {
      candidate: string;
      constructor(init: { candidate: string }) {
        this.candidate = init.candidate;
      }
    } as unknown as typeof RTCIceCandidate;

    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: originalMediaDevices,
      configurable: true,
    });
    globalThis.RTCPeerConnection = originalPC;
    globalThis.WebSocket = originalWS;
    globalThis.MediaStream = originalMS;
    globalThis.RTCSessionDescription = originalSD;
    globalThis.RTCIceCandidate = originalIC;
    vi.clearAllMocks();
  });

  it("captures voice-processed audio track, mounts dedicated remote <audio>, and mutes <video> to avoid echo", async () => {
    const audioTrack = new FakeTrack("audio", "a-1");
    const videoTrack = new FakeTrack("video", "v-1");
    const getUserMedia = vi.fn().mockResolvedValue(new FakeMediaStream([audioTrack, videoTrack]));
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia, enumerateDevices: vi.fn().mockResolvedValue([]) },
      configurable: true,
    });

    render(
      <InterviewVideoRoom
        interviewId="int-1"
        role="interviewer"
        peerPresentOnJoin={true}
        onEnded={() => {}}
      />,
    );

    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        audio: expect.objectContaining({
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }),
      }),
    );

    // Remote audio element exists and remote video stays muted (no duplicate playback)
    expect(screen.getByTestId("remote-audio")).toBeInTheDocument();
    expect((screen.getByTestId("remote-video") as HTMLVideoElement).muted).toBe(true);

    // Toggle mic mutes actual audio track and reports media_state
    await waitFor(() => expect(lastSocket).not.toBeNull());
    await userEvent.click(screen.getByTitle("Mute Microphone"));
    expect(audioTrack.enabled).toBe(false);
    expect(lastSocket!.sent).toContainEqual({
      type: "media_state",
      payload: { camera: true, mic: false },
    });
  });

  it("buffers early ICE candidates until remoteDescription is set and flushes them after offer", async () => {
    const getUserMedia = vi.fn().mockResolvedValue(
      new FakeMediaStream([new FakeTrack("audio", "a-1"), new FakeTrack("video", "v-1")]),
    );
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia, enumerateDevices: vi.fn().mockResolvedValue([]) },
      configurable: true,
    });

    render(
      <InterviewVideoRoom
        interviewId="int-1"
        role="candidate"
        peerPresentOnJoin={true}
        onEnded={() => {}}
      />,
    );

    await waitFor(() => expect(lastSocket).not.toBeNull());

    // Early ICE arrives BEFORE offer
    await act(async () => {
      lastSocket!.onmessage?.({
        data: JSON.stringify({
          type: "signal",
          payload: { kind: "ice", candidate: { candidate: "cand-1" } },
        }),
      });
    });
    await waitFor(() => expect(lastPeer).not.toBeNull());
    expect(lastPeer!.addIceCandidate).not.toHaveBeenCalled();

    // Offer arrives -> sets remoteDescription -> flushes buffered ICE -> sends answer
    await act(async () => {
      lastSocket!.onmessage?.({
        data: JSON.stringify({
          type: "signal",
          payload: { kind: "offer", sdp: "v=0-offer" },
        }),
      });
    });

    await waitFor(() => expect(lastPeer!.addIceCandidate).toHaveBeenCalledTimes(1));
    expect(lastSocket!.sent).toContainEqual({
      type: "signal",
      payload: { kind: "answer", sdp: "v=0-answer" },
    });
  });

  it("adds sendrecv audio transceiver when local microphone is unavailable and surfaces helpful error", async () => {
    const notFound = new DOMException("No mic", "NotFoundError");
    const getUserMedia = vi.fn().mockRejectedValue(notFound);
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia, enumerateDevices: vi.fn().mockResolvedValue([]) },
      configurable: true,
    });

    render(
      <InterviewVideoRoom
        interviewId="int-1"
        role="interviewer"
        peerPresentOnJoin={true}
        onEnded={() => {}}
      />,
    );

    expect(await screen.findByText(/No camera and microphone was found/i)).toBeInTheDocument();
    expect(screen.getByText("Retry Mic")).toBeInTheDocument();

    await act(async () => {
      lastSocket?.onmessage?.({
        data: JSON.stringify({
          type: "joined",
          payload: { role: "interviewer", peer_present: true, peer_media: null },
        }),
      });
    });

    await waitFor(() => expect(lastPeer).not.toBeNull());
    expect(lastPeer!.addTransceiver).toHaveBeenCalledWith("audio", { direction: "sendrecv" });
  });

  it("shows Enable Audio button when browser blocks remote audio autoplay", async () => {
    const getUserMedia = vi.fn().mockResolvedValue(
      new FakeMediaStream([new FakeTrack("audio", "a-1"), new FakeTrack("video", "v-1")]),
    );
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia, enumerateDevices: vi.fn().mockResolvedValue([]) },
      configurable: true,
    });

    let blockAudioOnce = true;
    const playMock = vi.fn(function (this: HTMLMediaElement) {
      if (this.tagName === "AUDIO" && blockAudioOnce) {
        blockAudioOnce = false;
        return Promise.reject(new DOMException("Autoplay blocked", "NotAllowedError"));
      }
      return Promise.resolve();
    });
    HTMLMediaElement.prototype.play = playMock;

    render(
      <InterviewVideoRoom
        interviewId="int-1"
        role="candidate"
        peerPresentOnJoin={true}
        onEnded={() => {}}
      />,
    );

    await waitFor(() => expect(lastSocket).not.toBeNull());
    await act(async () => {
      lastSocket!.onmessage?.({
        data: JSON.stringify({
          type: "joined",
          payload: { role: "candidate", peer_present: true, peer_media: null },
        }),
      });
    });

    await waitFor(() => expect(lastPeer).not.toBeNull());
    await act(async () => {
      lastPeer!.ontrack?.({ track: new FakeTrack("audio", "remote-a-1") });
    });

    const enableBtn = await screen.findByRole("button", { name: "Enable Audio" });
    await userEvent.click(enableBtn);
    expect(playMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("shows HTTPS/localhost message when navigator.mediaDevices is unavailable (plain HTTP LAN)", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: undefined,
      configurable: true,
    });

    render(
      <InterviewVideoRoom
        interviewId="int-1"
        role="candidate"
        peerPresentOnJoin={false}
        onEnded={() => {}}
      />,
    );

    expect(
      await screen.findByText(/Browsers require HTTPS or localhost for microphone access/i),
    ).toBeInTheDocument();
  });
});
