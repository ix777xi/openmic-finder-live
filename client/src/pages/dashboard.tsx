import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Search, MapPin, Clock, ExternalLink, Mic2, Music, Laugh, Theater, PenTool, Filter, LayoutGrid, LayoutList } from "lucide-react";
import type { OpenMic } from "@shared/schema";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Monthly", "Weekly", "Varies"];

const DAY_COLORS: Record<string, string> = {
  Monday: "bg-pink-500/15 text-pink-400 border-pink-500/30",
  Tuesday: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  Wednesday: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  Thursday: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  Friday: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  Saturday: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  Sunday: "bg-red-500/15 text-red-400 border-red-500/30",
  Monthly: "bg-slate-500/15 text-slate-400 border-slate-500/30",
  Weekly: "bg-slate-500/15 text-slate-400 border-slate-500/30",
  Varies: "bg-slate-500/15 text-slate-400 border-slate-500/30",
};

const TYPE_COLORS: Record<string, string> = {
  Music: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  Comedy: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  Mixed: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  Poetry: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

const TYPE_ICONS: Record<string, any> = {
  Music: Music,
  Comedy: Laugh,
  Mixed: Theater,
  Poetry: PenTool,
};

const SOURCE_COLORS: Record<string, string> = {
  curated: "bg-primary/15 text-primary border-primary/30",
  eventbrite: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  songkick: "bg-pink-500/15 text-pink-400 border-pink-500/30",
  web: "bg-blue-500/15 text-blue-400 border-blue-500/30",
};

function getDistClass(dist: number | null | undefined): string {
  if (!dist) return "text-muted-foreground";
  if (dist < 10) return "text-emerald-400";
  if (dist < 25) return "text-blue-400";
  return "text-muted-foreground";
}

export default function Dashboard() {
  const [search, setSearch] = useState("");
  const [dayFilter, setDayFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [maxDist, setMaxDist] = useState(40);
  const [view, setView] = useState<"table" | "cards">("table");
  const [sortCol, setSortCol] = useState<string>("distance");
  const [sortDir, setSortDir] = useState<number>(1);

  // Auto-refresh every 30 seconds
  const { data: mics = [], isLoading } = useQuery<OpenMic[]>({
    queryKey: ["/api/mics"],
    refetchInterval: 30000,
  });

  const { data: stats } = useQuery<any>({
    queryKey: ["/api/stats"],
    refetchInterval: 30000,
  });

  const filtered = useMemo(() => {
    let result = [...mics];

    if (dayFilter !== "all") result = result.filter(m => m.day === dayFilter);
    if (typeFilter !== "all") result = result.filter(m => m.type === typeFilter);
    if (maxDist < 40) result = result.filter(m => m.distance && m.distance <= maxDist);
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(m =>
        (m.venue + " " + m.city + " " + (m.details || "") + " " + m.day + " " + m.type).toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => {
      let av: any, bv: any;
      switch (sortCol) {
        case "venue": av = a.venue; bv = b.venue; break;
        case "day": av = a.day; bv = b.day; break;
        case "time": av = a.time || ""; bv = b.time || ""; break;
        case "type": av = a.type; bv = b.type; break;
        case "distance": av = a.distance || 999; bv = b.distance || 999; break;
        default: av = a.distance || 999; bv = b.distance || 999;
      }
      if (av < bv) return -1 * sortDir;
      if (av > bv) return 1 * sortDir;
      return 0;
    });

    return result;
  }, [mics, dayFilter, typeFilter, maxDist, search, sortCol, sortDir]);

  const today = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][new Date().getDay()];

  const dayCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of mics) {
      counts[m.day] = (counts[m.day] || 0) + 1;
    }
    return counts;
  }, [mics]);

  function handleSort(col: string) {
    if (sortCol === col) setSortDir(d => d * -1);
    else { setSortCol(col); setSortDir(1); }
  }

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-5">
      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <StatCard label="Total Venues" value={stats?.total || mics.length} />
        <StatCard label="Tonight" value={stats?.tonight ?? filtered.filter(m => m.day === today).length} accent />
        <StatCard label="This Week" value={stats?.thisWeek ?? "—"} />
        <StatCard label="Cities" value={stats?.cities ?? "—"} />
      </div>

      <div className="flex flex-col lg:flex-row gap-5">
        {/* Sidebar Filters */}
        <div className="lg:w-56 flex-shrink-0 space-y-5">
          {/* Search */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2 block">Search</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                data-testid="input-search"
                placeholder="Venue, city, details..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8 h-8 text-xs bg-card"
              />
            </div>
          </div>

          {/* Day Filter */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2 block">Day of Week</label>
            <div className="space-y-1">
              <FilterBtn active={dayFilter === "all"} onClick={() => setDayFilter("all")} label="All Days" count={mics.length} />
              {DAYS.map(d => (dayCounts[d] || 0) > 0 && (
                <FilterBtn key={d} active={dayFilter === d} onClick={() => setDayFilter(d)} label={d} count={dayCounts[d] || 0} day={d} />
              ))}
            </div>
          </div>

          {/* Type Filter */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2 block">Type</label>
            <div className="flex flex-wrap gap-1.5">
              {["all", "Music", "Comedy", "Mixed", "Poetry"].map(t => (
                <button
                  key={t}
                  data-testid={`filter-type-${t}`}
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                    typeFilter === t
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:border-primary/50 hover:text-primary"
                  }`}
                >
                  {t === "all" ? "All" : t}
                </button>
              ))}
            </div>
          </div>

          {/* Distance */}
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2 block">Max Distance</label>
            <Slider
              data-testid="slider-distance"
              value={[maxDist]}
              onValueChange={v => setMaxDist(v[0])}
              min={5}
              max={40}
              step={5}
              className="my-2"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>5 mi</span>
              <span className="font-mono text-primary">{maxDist} mi</span>
              <span>40 mi</span>
            </div>
          </div>

          <div className="pt-2 text-[10px] text-muted-foreground border-t border-border">
            Auto-refreshing every 30s
            <br />
            <a href="https://www.facebook.com/groups/openmicscene/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
              FB Open Mic Scene Group
            </a>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-muted-foreground">
              Showing <span className="font-mono font-semibold text-foreground">{filtered.length}</span> open mics
            </span>
            <div className="flex gap-1">
              <Button variant={view === "table" ? "secondary" : "ghost"} size="sm" className="h-7 w-7 p-0" onClick={() => setView("table")} data-testid="btn-view-table">
                <LayoutList className="w-3.5 h-3.5" />
              </Button>
              <Button variant={view === "cards" ? "secondary" : "ghost"} size="sm" className="h-7 w-7 p-0" onClick={() => setView("cards")} data-testid="btn-view-cards">
                <LayoutGrid className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-2">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="h-14 bg-card rounded-lg animate-pulse" />
              ))}
            </div>
          ) : view === "table" ? (
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs" data-testid="table-mics">
                  <thead>
                    <tr className="bg-card border-b border-border">
                      <Th col="venue" label="Venue" current={sortCol} dir={sortDir} onClick={handleSort} />
                      <Th col="day" label="Day" current={sortCol} dir={sortDir} onClick={handleSort} />
                      <Th col="time" label="Time" current={sortCol} dir={sortDir} onClick={handleSort} />
                      <Th col="type" label="Type" current={sortCol} dir={sortDir} onClick={handleSort} />
                      <Th col="distance" label="Distance" current={sortCol} dir={sortDir} onClick={handleSort} />
                      <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Details</th>
                      <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Source</th>
                      <th className="px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(mic => (
                      <tr key={mic.id} className="border-b border-border last:border-0 hover:bg-card/60 transition-colors" data-testid={`row-mic-${mic.id}`}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[13px]">{mic.venue}</div>
                          <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <MapPin className="w-3 h-3" />{mic.city}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant="outline" className={`text-[10px] font-semibold ${DAY_COLORS[mic.day] || DAY_COLORS.Varies}`}>
                            {mic.day}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap">{mic.time || "—"}</td>
                        <td className="px-3 py-2.5">
                          <Badge variant="outline" className={`text-[10px] ${TYPE_COLORS[mic.type] || ""}`}>
                            {mic.type}
                          </Badge>
                        </td>
                        <td className={`px-3 py-2.5 font-mono text-[12px] font-semibold ${getDistClass(mic.distance)}`}>
                          {mic.distance ? `${mic.distance} mi` : "—"}
                        </td>
                        <td className="px-3 py-2.5 max-w-[200px]">
                          <div className="text-[11px] text-muted-foreground line-clamp-2">{mic.details || "—"}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant="outline" className={`text-[9px] ${SOURCE_COLORS[mic.source] || ""}`}>
                            {mic.source}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          {mic.link && mic.link !== "#" && (
                            <a href={mic.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-card border border-border text-[11px] text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors">
                              <ExternalLink className="w-3 h-3" />
                              {mic.linkText || "Link"}
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filtered.length === 0 && (
                <div className="py-12 text-center text-muted-foreground">
                  <Mic2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p className="text-sm font-medium">No results found</p>
                  <p className="text-xs">Try adjusting your filters</p>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map(mic => (
                <MicCard key={mic.id} mic={mic} />
              ))}
              {filtered.length === 0 && (
                <div className="col-span-2 py-12 text-center text-muted-foreground">
                  <Mic2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p className="text-sm font-medium">No results found</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: any; accent?: boolean }) {
  return (
    <Card className="bg-card border-border" data-testid={`stat-${label.toLowerCase().replace(/\s/g, '-')}`}>
      <CardContent className="p-3 text-center">
        <div className={`font-mono text-xl font-bold ${accent ? "text-primary" : "text-foreground"}`}>{value}</div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">{label}</div>
      </CardContent>
    </Card>
  );
}

function FilterBtn({ active, onClick, label, count, day }: { active: boolean; onClick: () => void; label: string; count: number; day?: string }) {
  return (
    <button
      data-testid={`filter-day-${label.toLowerCase()}`}
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors ${
        active ? "bg-card border border-border text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-card/50"
      }`}
    >
      {day && <span className={`w-2 h-2 rounded-full ${DAY_COLORS[day]?.split(" ")[0]?.replace("/15", "") || "bg-slate-500"}`} style={{ backgroundColor: getDayDotColor(day) }} />}
      {!day && <span className="w-2 h-2 rounded-full bg-white/20" />}
      <span className="flex-1 text-left">{label}</span>
      <span className="font-mono text-[10px] text-muted-foreground">{count}</span>
    </button>
  );
}

function getDayDotColor(day: string): string {
  const map: Record<string, string> = {
    Monday: "#f472b6", Tuesday: "#fb923c", Wednesday: "#facc15", Thursday: "#4ade80",
    Friday: "#60a5fa", Saturday: "#c084fc", Sunday: "#f87171", Monthly: "#94a3b8",
    Weekly: "#94a3b8", Varies: "#64748b",
  };
  return map[day] || "#64748b";
}

function Th({ col, label, current, dir, onClick }: { col: string; label: string; current: string; dir: number; onClick: (col: string) => void }) {
  return (
    <th
      className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground cursor-pointer hover:text-foreground whitespace-nowrap select-none"
      onClick={() => onClick(col)}
    >
      {label}{" "}
      <span className={`${current === col ? "text-primary" : "opacity-30"}`}>
        {current === col ? (dir === 1 ? "↑" : "↓") : "↕"}
      </span>
    </th>
  );
}

function MicCard({ mic }: { mic: OpenMic }) {
  return (
    <Card className="bg-card border-border hover:border-primary/40 transition-colors" data-testid={`card-mic-${mic.id}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <div className="font-semibold text-sm">{mic.venue}</div>
            <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3" />{mic.city}
            </div>
          </div>
          <span className={`font-mono text-xs font-semibold ${getDistClass(mic.distance)}`}>
            {mic.distance ? `${mic.distance} mi` : "—"}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          <Badge variant="outline" className={`text-[10px] font-semibold ${DAY_COLORS[mic.day] || DAY_COLORS.Varies}`}>{mic.day}</Badge>
          <Badge variant="outline" className={`text-[10px] ${TYPE_COLORS[mic.type] || ""}`}>{mic.type}</Badge>
          <Badge variant="outline" className={`text-[9px] ${SOURCE_COLORS[mic.source] || ""}`}>{mic.source}</Badge>
        </div>
        <div className="font-mono text-[11px] text-muted-foreground mb-2">
          <Clock className="w-3 h-3 inline mr-1" />{mic.time || "Check schedule"}
        </div>
        <div className="text-[11px] text-muted-foreground line-clamp-2 mb-3">{mic.details || "—"}</div>
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <span className="text-[10px] text-muted-foreground">Sign-up: {mic.signup || "In-person"}</span>
          {mic.link && mic.link !== "#" && (
            <a href={mic.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
              <ExternalLink className="w-3 h-3" />{mic.linkText || "Link"}
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
