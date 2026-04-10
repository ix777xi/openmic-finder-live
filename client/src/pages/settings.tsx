import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import { Key, CheckCircle2, ExternalLink, Info } from "lucide-react";

export default function Settings() {
  const { toast } = useToast();

  const { data: keys = [] } = useQuery<any[]>({
    queryKey: ["/api/keys"],
  });

  const [eventbriteKey, setEventbriteKey] = useState("");
  const [songkickKey, setSongkickKey] = useState("");

  const saveKey = useMutation({
    mutationFn: (payload: { service: string; apiKey: string }) => apiRequest("POST", "/api/keys", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/keys"] });
      toast({ title: "API key saved", description: "The key has been stored. Feeds will use it on the next run." });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const apiServices = [
    {
      id: "eventbrite",
      name: "Eventbrite",
      desc: "Search for 'open mic' events across OC + San Diego. Free tier: 500 requests/day.",
      getUrl: "https://www.eventbrite.com/platform/api#/reference/event/search",
      signupUrl: "https://www.eventbrite.com/platform/api-keys",
      value: eventbriteKey,
      setValue: setEventbriteKey,
    },
    {
      id: "songkick",
      name: "Songkick",
      desc: "Search for concerts and events by artist 'open mic' in LA/OC and San Diego metro areas.",
      getUrl: "https://www.songkick.com/developer",
      signupUrl: "https://www.songkick.com/api_key_requests/new",
      value: songkickKey,
      setValue: setSongkickKey,
    },
  ];

  return (
    <div className="max-w-screen-lg mx-auto px-4 py-5 space-y-5">
      <div>
        <h1 className="text-lg font-bold flex items-center gap-2">
          <Key className="w-5 h-5 text-primary" />
          API Keys & Settings
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Configure external API keys to enable live data feeds. Without keys, the system uses curated data only.
        </p>
      </div>

      {/* API Key Cards */}
      {apiServices.map(svc => {
        const keyData = keys.find((k: any) => k.service === svc.id);
        return (
          <Card key={svc.id} className="bg-card border-border" data-testid={`settings-${svc.id}`}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">{svc.name} API</CardTitle>
                {keyData?.configured ? (
                  <Badge variant="outline" className="text-[9px] bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3 mr-1" />configured
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[9px] bg-yellow-500/15 text-yellow-400 border-yellow-500/30">
                    not set
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs">{svc.desc}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {keyData?.configured && (
                <div className="text-xs font-mono text-muted-foreground bg-background/50 rounded px-2 py-1">
                  Current: {keyData.maskedKey}
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  data-testid={`input-key-${svc.id}`}
                  placeholder="Paste your API key..."
                  value={svc.value}
                  onChange={e => svc.setValue(e.target.value)}
                  type="password"
                  className="h-8 text-xs bg-background"
                />
                <Button
                  data-testid={`btn-save-${svc.id}`}
                  size="sm"
                  className="h-8 text-xs"
                  disabled={!svc.value || saveKey.isPending}
                  onClick={() => {
                    saveKey.mutate({ service: svc.id, apiKey: svc.value });
                    svc.setValue("");
                  }}
                >
                  Save
                </Button>
              </div>
              <div className="flex gap-3 text-[11px]">
                <a href={svc.signupUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                  <ExternalLink className="w-3 h-3" />Get API key
                </a>
                <a href={svc.getUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground flex items-center gap-1">
                  <Info className="w-3 h-3" />Docs
                </a>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {/* Info Panel */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">How Data Sources Work</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-3">
          <div>
            <span className="font-semibold text-foreground">Curated (always active):</span> 31 hand-verified venues in OC + SD area. These run without any API keys.
          </div>
          <div>
            <span className="font-semibold text-foreground">Eventbrite:</span> Searches for "open mic" events across Orange County, San Diego, Laguna Beach, Irvine, Long Beach. Requires a free API key (500 req/day).
          </div>
          <div>
            <span className="font-semibold text-foreground">Songkick:</span> Searches concerts/events tagged "open mic" in LA/OC (metro 17835) and San Diego (metro 11086) areas. Requires a free API key.
          </div>
          <div>
            <span className="font-semibold text-foreground">OC Standup & LocalLiveMusic:</span> Periodically scans these public web pages for new open mic mentions. No key needed.
          </div>
          <div>
            <span className="font-semibold text-foreground">Facebook Open Mic Scene:</span> Facebook deprecated public group data access in 2023. The{" "}
            <a href="https://www.facebook.com/groups/openmicscene/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
              group
            </a>{" "}
            requires login — check it manually and add venues through the admin panel.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
