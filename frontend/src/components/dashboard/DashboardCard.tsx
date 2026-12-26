import { Link } from "react-router-dom";

interface DashboardCardProps {
  title: string;
  children: React.ReactNode;
  action?: { label: string; href: string };
  className?: string;
}

export function DashboardCard({ title, children, action, className = "" }: DashboardCardProps) {
  return (
    <div className={`card p-6 dark:bg-[#0D1B33] dark:border-[#203858] ${className}`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="section-title dark:text-white">{title}</h2>
        {action && (
          <Link
            to={action.href}
            className="text-sm font-medium text-primary-600 dark:text-blue-400 transition-colors hover:text-primary-700 dark:hover:text-blue-300"
          >
            {action.label}
          </Link>
        )}
      </div>
      {children}
    </div>
  );
}
