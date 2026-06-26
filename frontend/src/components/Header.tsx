import { Link, useLocation } from "react-router-dom";
import { Cloud, FileText, Zap, Settings } from "lucide-react";
import clsx from "clsx";

const navItems = [
  { path: "/", label: "Analyze", icon: Zap },
  { path: "/reports", label: "Reports", icon: FileText },
  { path: "/settings", label: "Settings", icon: Settings },
];

export default function Header() {
  const location = useLocation();

  return (
    <header className="border-b border-gray-800 bg-gray-950/90 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center group-hover:bg-blue-500 transition-colors">
              <Cloud className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-white text-lg hidden sm:block">
              Cloud Cost Optimizer
            </span>
            <span className="font-bold text-white text-lg sm:hidden">CCO</span>
            <span className="text-xs text-blue-400 font-medium bg-blue-950 px-2 py-0.5 rounded-full border border-blue-800 hidden sm:block">
              AI
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {navItems.map(({ path, label, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className={clsx(
                  "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                  location.pathname === path
                    ? "bg-blue-600/20 text-blue-400 border border-blue-700/50"
                    : "text-gray-400 hover:text-gray-200 hover:bg-gray-800"
                )}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
