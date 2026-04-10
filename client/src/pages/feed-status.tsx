import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Activity, Play, Square, RefreshCw, CheckCircle2, XCircle, AlertCircle, Clock } from "lucide-react";
import type { FeedLog } from "@shared/schema";

export default function FeedStatus() {
  const { data: status, isLoading } = useQuery<any>({
    queryKey: ["/api/feeds/status"],
    refetchInterval: 5000,
  });

  const { data: logs = [] } = useQuery<FeedLog[]>({
    queryKey: ["/api/feeds/logs"],
    refetchInterval: 10000,
  });

  const runFeed = useMutation({
    mutationFn: () => apiRequest("POST", "/api/feeds/run"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/feeds/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feeds/logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/mics"] });
    },
  });

  const toggleScheduler = useMutation({
    mutationFn: (action: string) => apiRequest("POST", "/api/feeds/scheduler", { action, intervalMs: 30000 }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/feeds/status"] });
    },
  });

  const sources = [
    { id: "eventbrite", name: "Eventbrite API", icon: "🎫", desc: "Event search for 'open mic' in OC + SD metros" },
    { id: "songkick", name: "Songkick API", icon: "🎵", desc: "Concert/event search for open mic artists" },
    { id: "ocstandup", name: "OC Standup List", icon: "🎤", desc: "Web page scan of orangecountystandup.com" },
    { id: "locallivemusic", name: "LocalLiveMusic.us", icon: "📻", desc: "Web page scan for open mic mentions" },
    { id: "facebook", name: "FB Open Mic Scene", icon: "📘", desc: "Group requires login — manual check only" },
  ];

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-5">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            Live Feed Status
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Data sources polling every {(status?.intervalMs || 30000) / 1000}s — {status?.activeMics || "—"} active venues
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            data-testid="btn-run-feed"
            size="sm"
            variant="outline"
            onClick={() => runFeed.mutate()}
            disabled={runFeed.isPending || status?.isFetching}
            className="h-8 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${runFeed.isPending ? "animate-spin" : ""}`} />
            Run Now
          </Button>
          <Button
            data-testid="btn-toggle-scheduler"
            size="sm"
            variant={status?.isRunning ? "destructive" : "default"}
            onClick={() => toggleScheduler.mutate(status?.isRunning ? "stop" : "start")}
            className="h-8 text-xs"
          >
            {status?.isRunning ? (
              <><Square className="w-3.5 h-3.5 mr-1.5" /> Stop Scheduler</>
            ) : (
              <><Play className="w-3.5 h-3.5 mr-1.5" /> Start Scheduler</>
            )}
          </Button>
        </div>
      </div>

      {/* Source Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
        {sources.map(src => {
          const srcStatus = status?.sourceStatus?.[src.id];
          return (
            <Card key={src.id} className="bg-card border-border" data-testid={`source-${src.id}`}>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-lg">{src.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{src.name}</div>
                    <div className="text-[10px] text-muted-foreground">{src.desc}</div>
                  </div>
                  {srcStatus ? (
                    <StatusBadge status={srcStatus.status} />
                  ) : (
                    <Badge variant="outline" className="text-[9px] bg-muted/30">waiting</Badge>
                  )}
                </div>
                {srcStatus && (
                  <div className="text-[11px] text-muted-foreground mt-2 space-y-0.5">
                    <div>Found: <span className="font-mono text-foreground">{srcStatus.eventsFound}</span> | New: <span className="font-mono text-foreground">{srcStatus.newEvents}</span></div>
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(srcStatus.timestamp).toLocaleTimeString()}
                    </div>
                    {srcStatus.message && <div className="text-[10px] opacity-70">{srcStatus.message}</div>}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Feed Logs */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Feed Activity Log</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-card sticky top-0">
                  <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Time</th>
                  <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Source</th>
                  <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
                  <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Found</th>
                  <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">New</th>
                  <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Message</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => (
                  <tr key={log.id} className="border-b border-border last:border-0 hover:bg-card/60" data-testid={`log-${log.id}`}>
                    <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-3 py-2 font-medium">{log.source}</td>
                    <td className="px-3 py-2"><StatusBadge status={log.status} /></td>
                    <td className="px-3 py-2 font-mono">{log.eventsFound}</td>
                    <td className="px-3 py-2 font-mono">{log.newEvents}</td>
                    <td className="px-3 py-2 text-muted-foreground max-w-[300px] truncate">{log.message}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">No feed activity yet. Click "Run Now" to start.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "success") return (
    <Badge variant="outline" className="text-[9px] bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
      <CheckCircle2 className="w-3 h-3 mr-1" />success
    </Badge>
  );
  if (status === "error") return (
    <Badge variant="outline" className="text-[9px] bg-red-500/15 text-red-400 border-red-500/30">
      <XCircle className="w-3 h-3 mr-1" />error
    </Badge>
  );
  if (status === "skipped") return (
    <Badge variant="outline" className="text-[9px] bg-yellow-500/15 text-yellow-400 border-yellow-500/30">
      <AlertCircle className="w-3 h-3 mr-1" />skipped
    </Badge>
  );
  return <Badge variant="outline" className="text-[9px]">{status}</Badge>;
}
