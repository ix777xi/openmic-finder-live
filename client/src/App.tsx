import { Switch, Route, Router, Link } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import Dashboard from "./pages/dashboard";
import FeedStatus from "./pages/feed-status";
import Settings from "./pages/settings";
import NotFound from "./pages/not-found";
import { Mic2, Activity, Settings as SettingsIcon } from "lucide-react";
import { useLocation } from "wouter";
import { useEffect } from "react";

function Nav() {
  const [location] = useLocation();
  const navItems = [
    { path: "/", label: "Open Mics", icon: Mic2 },
    { path: "/feeds", label: "Live Feeds", icon: Activity },
    { path: "/settings", label: "Settings", icon: SettingsIcon },
  ];

  return (
    <nav className="border-b border-border bg-card" data-testid="nav-bar">
      <div className="max-w-screen-xl mx-auto px-4 flex items-center h-14 gap-1">
        <div className="flex items-center gap-2 mr-6">
          <svg aria-label="Open Mic Finder logo" width="28" height="28" viewBox="0 0 44 44" fill="none">
            <rect width="44" height="44" rx="10" fill="hsl(260 12% 12%)"/>
            <ellipse cx="22" cy="18" rx="6" ry="9" stroke="hsl(270 70% 72%)" strokeWidth="2.5" fill="none"/>
            <path d="M12 22c0 5.523 4.477 10 10 10s10-4.477 10-10" stroke="hsl(270 70% 72%)" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
            <line x1="22" y1="32" x2="22" y2="38" stroke="hsl(270 70% 72%)" strokeWidth="2.5" strokeLinecap="round"/>
            <line x1="16" y1="38" x2="28" y2="38" stroke="hsl(270 70% 72%)" strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
          <span className="font-semibold text-sm tracking-tight">Open Mic <span className="text-primary">Finder</span></span>
        </div>
        {navItems.map(item => {
          const isActive = location === item.path || (item.path !== "/" && location.startsWith(item.path));
          return (
            <Link key={item.path} href={item.path}>
              <button
                data-testid={`nav-${item.label.toLowerCase().replace(/\s/g, '-')}`}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                <item.icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            </Link>
          );
        })}
        <div className="ml-auto flex items-center gap-2">
          <PulsingDot />
          <span className="text-[11px] text-muted-foreground font-mono">LIVE</span>
        </div>
      </div>
    </nav>
  );
}

function PulsingDot() {
  return (
    <span className="relative flex h-2 w-2">
      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
    </span>
  );
}

function AppContent() {
  // Force dark mode
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/feeds" component={FeedStatus} />
        <Route path="/settings" component={Settings} />
        <Route component={NotFound} />
      </Switch>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router hook={useHashLocation}>
        <AppContent />
      </Router>
      <Toaster />
    </QueryClientProvider>
  );
}

export default App;
