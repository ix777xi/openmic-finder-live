import { storage } from "./storage";
import type { InsertOpenMic } from "@shared/schema";

// Dana Point center
const DANA_LAT = 33.4669;
const DANA_LNG = -117.6981;

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calcDistance(lat?: number | null, lng?: number | null): number | undefined {
  if (lat && lng) return parseFloat(haversine(DANA_LAT, DANA_LNG, lat, lng).toFixed(1));
  return undefined;
}

const now = () => new Date().toISOString();

// ═══════════════════════════════════════════════════
// EVENTBRITE FEED
// ═══════════════════════════════════════════════════
async function fetchEventbrite(): Promise<{ found: number; added: number }> {
  const key = storage.getApiKey("eventbrite");
  if (!key) return { found: 0, added: 0 };

  let found = 0, added = 0;

  const locations = [
    "Orange County, CA",
    "San Diego, CA",
    "Laguna Beach, CA",
    "Irvine, CA",
    "Long Beach, CA",
  ];

  for (const loc of locations) {
    try {
      const params = new URLSearchParams({
        q: "open mic",
        "location.address": loc,
        "location.within": "40mi",
        expand: "venue",
        sort_by: "date",
      });

      const res = await fetch(
        `https://www.eventbriteapi.com/v3/events/search/?${params}`,
        { headers: { Authorization: `Bearer ${key.apiKey}` } }
      );

      if (!res.ok) {
        console.log(`Eventbrite ${loc}: ${res.status}`);
        continue;
      }

      const data = await res.json();
      const events = data.events || [];
      found += events.length;

      for (const ev of events) {
        const nameLC = (ev.name?.text || "").toLowerCase();
        const descLC = (ev.description?.text || "").toLowerCase();
        if (!nameLC.includes("open mic") && !descLC.includes("open mic")) continue;

        const venue = ev.venue;
        const lat = venue?.latitude ? parseFloat(venue.latitude) : undefined;
        const lng = venue?.longitude ? parseFloat(venue.longitude) : undefined;

        let type: string = "Music";
        if (nameLC.includes("comedy") || descLC.includes("comedy")) type = "Comedy";
        else if (nameLC.includes("poetry") || nameLC.includes("spoken word")) type = "Poetry";
        else if (nameLC.includes("mixed") || (nameLC.includes("comedy") && nameLC.includes("music"))) type = "Mixed";

        const startDate = ev.start?.local ? new Date(ev.start.local) : null;
        const dayOfWeek = startDate ? ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][startDate.getDay()] : "Varies";

        const mic: InsertOpenMic = {
          venue: ev.venue?.name || ev.name?.text || "Unknown Venue",
          city: venue?.address?.city || loc.split(",")[0],
          address: venue?.address?.localized_address_display || undefined,
          lat, lng,
          day: dayOfWeek,
          time: startDate ? startDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) : undefined,
          type,
          details: (ev.description?.text || "").substring(0, 200),
          signup: ev.url ? "Online via Eventbrite" : undefined,
          link: ev.url || undefined,
          linkText: "Eventbrite",
          distance: calcDistance(lat, lng),
          source: "eventbrite",
          sourceId: ev.id,
          lastSeen: now(),
          isActive: 1,
        };

        storage.upsertOpenMic(mic);
        added++;
      }
    } catch (err) {
      console.error(`Eventbrite error (${loc}):`, err);
    }
  }

  return { found, added };
}

// ═══════════════════════════════════════════════════
// SONGKICK FEED
// ═══════════════════════════════════════════════════
async function fetchSongkick(): Promise<{ found: number; added: number }> {
  const key = storage.getApiKey("songkick");
  if (!key) return { found: 0, added: 0 };

  let found = 0, added = 0;

  // Songkick metro area IDs: San Diego = 11086, LA = 17835 (covers OC)
  const metros = [
    { id: "17835", name: "Los Angeles / OC" },
    { id: "11086", name: "San Diego" },
  ];

  for (const metro of metros) {
    try {
      const res = await fetch(
        `https://api.songkick.com/api/3.0/events.json?apikey=${key.apiKey}&artist_name=open+mic&location=sk:${metro.id}&per_page=50`
      );

      if (!res.ok) {
        console.log(`Songkick ${metro.name}: ${res.status}`);
        continue;
      }

      const data = await res.json();
      const events = data.resultsPage?.results?.event || [];
      found += events.length;

      for (const ev of events) {
        const lat = ev.venue?.lat || ev.location?.lat;
        const lng = ev.venue?.lng || ev.location?.lng;
        const startDate = ev.start?.date ? new Date(ev.start.date) : null;
        const dayOfWeek = startDate ? ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][startDate.getDay()] : "Varies";

        const mic: InsertOpenMic = {
          venue: ev.venue?.displayName || "Unknown Venue",
          city: ev.location?.city?.split(",")[0] || metro.name,
          address: undefined,
          lat, lng,
          day: dayOfWeek,
          time: ev.start?.time || undefined,
          type: "Music",
          details: ev.displayName || undefined,
          signup: undefined,
          link: ev.uri || undefined,
          linkText: "Songkick",
          distance: calcDistance(lat, lng),
          source: "songkick",
          sourceId: String(ev.id),
          lastSeen: now(),
          isActive: 1,
        };

        storage.upsertOpenMic(mic);
        added++;
      }
    } catch (err) {
      console.error(`Songkick error (${metro.name}):`, err);
    }
  }

  return { found, added };
}

// ═══════════════════════════════════════════════════
// WEB SCRAPE — OC Standup Open Mic List
// ═══════════════════════════════════════════════════
async function fetchOCStandup(): Promise<{ found: number; added: number }> {
  let found = 0, added = 0;

  try {
    const res = await fetch("https://www.orangecountystandup.com/socal-open-mic-list", {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" },
    });

    if (!res.ok) return { found: 0, added: 0 };

    const html = await res.text();
    // Extract venue blocks: look for patterns like "Venue Name @ Location"
    // The OC Standup page uses a fairly structured format
    const venuePattern = /(?:^|\n)([A-Z][^\n]{5,60})\s*[-–—@]\s*([A-Za-z\s]+(?:,\s*CA)?)/gm;
    const matches = [...html.matchAll(venuePattern)];
    found = matches.length;

    // Since the page structure varies, just log that we checked
    storage.addFeedLog({
      source: "ocstandup",
      status: "success",
      eventsFound: found,
      newEvents: 0,
      message: `Scanned page, found ${found} potential matches. Manual curation recommended.`,
      timestamp: now(),
    });
  } catch (err) {
    console.error("OC Standup error:", err);
  }

  return { found, added };
}

// ═══════════════════════════════════════════════════
// WEB SCRAPE — LocalLiveMusic.us
// ═══════════════════════════════════════════════════
async function fetchLocalLiveMusic(): Promise<{ found: number; added: number }> {
  let found = 0, added = 0;

  try {
    const res = await fetch("https://locallivemusic.us", {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" },
    });

    if (!res.ok) return { found: 0, added: 0 };

    const html = await res.text();
    // Look for open mic references
    const lcHtml = html.toLowerCase();
    const openMicMentions = (lcHtml.match(/open mic/g) || []).length;
    found = openMicMentions;

    storage.addFeedLog({
      source: "locallivemusic",
      status: "success",
      eventsFound: found,
      newEvents: 0,
      message: `Found ${found} "open mic" mentions on page.`,
      timestamp: now(),
    });
  } catch (err) {
    console.error("LocalLiveMusic error:", err);
  }

  return { found, added };
}

// ═══════════════════════════════════════════════════
// FACEBOOK GROUP FEED (public posts via mobile)
// ═══════════════════════════════════════════════════
async function fetchFacebookGroup(): Promise<{ found: number; added: number }> {
  // Facebook Graph API deprecated group event endpoints in 2023.
  // Public group posts require login. We log the attempt for transparency.
  storage.addFeedLog({
    source: "facebook",
    status: "skipped",
    eventsFound: 0,
    newEvents: 0,
    message: "Facebook Graph API does not support public group event queries. Login required — use manual check.",
    timestamp: now(),
  });
  return { found: 0, added: 0 };
}

// ═══════════════════════════════════════════════════
// CURATED SEED DATA (baseline 31 venues)
// ═══════════════════════════════════════════════════
export function seedCuratedData() {
  const existing = storage.getActiveOpenMics();
  if (existing.some(m => m.source === "curated")) return; // already seeded

  const CURATED: InsertOpenMic[] = [
    { venue: "The Rib Joint Roadhouse", city: "Dana Point", address: "34294 CA-1, Dana Point, CA 92629", lat: 33.4662, lng: -117.7020, day: "Tuesday", time: "6:00 PM – 10:00 PM", type: "Music", details: "Solo acoustic format. Bass, drums & electric guitar available. Text 949-701-7441 to RSVP.", signup: "Text 949-701-7441", link: "https://www.meetup.com/open-mic-rib-joint/", linkText: "Meetup", source: "curated", sourceId: "curated-rib-joint", lastSeen: now(), isActive: 1 },
    { venue: "Left Coast Taproom", city: "San Clemente", address: "1245 Puerta Del Sol, San Clemente, CA 92673", lat: 33.4269, lng: -117.6111, day: "Monday", time: "6:00 PM – 8:00 PM", type: "Comedy", details: "6-min sets. Mixed comedy mic. Host: @tannerkcomedy", signup: "slotted.co/leftcoastopenmic", link: "https://slotted.co/leftcoastopenmic", linkText: "Sign Up", source: "curated", sourceId: "curated-leftcoast", lastSeen: now(), isActive: 1 },
    { venue: "Beach Cities Rock Club @ Stuft Pizza", city: "San Clemente", address: "Stuft Pizza, San Clemente, CA", lat: 33.4248, lng: -117.6153, day: "Monthly", time: "1st Friday of month", type: "Music", details: "Monthly music open mic. All levels — singers, guitarists, poets.", signup: "RSVP at beachcitiesrockclub.com", link: "https://www.beachcitiesrockclub.com/openmic", linkText: "RSVP", source: "curated", sourceId: "curated-bcrc", lastSeen: now(), isActive: 1 },
    { venue: "Writers Round @ Laguna Beer Co.", city: "Laguna Beach", address: "422 S Coast Hwy, Laguna Beach, CA 92651", lat: 33.5428, lng: -117.7853, day: "Thursday", time: "6:00 PM (sign-ups 5:30 PM)", type: "Music", details: "Featured artist songwriter round / writers circle format.", signup: "In-person sign-up 5:30 PM", link: "#", linkText: "Info", source: "curated", sourceId: "curated-lagbeerco", lastSeen: now(), isActive: 1 },
    { venue: "Knuckleheads Sports Bar", city: "San Clemente", address: "1717 N El Camino Real, San Clemente, CA 92672", lat: 33.4498, lng: -117.6170, day: "Varies", time: "Check schedule", type: "Music", details: "Live music & open-mic vibe. Cheap drinks, casual crowd.", signup: "In-person", link: "https://www.yelp.com/biz/knuckleheads-sports-bar-san-clemente", linkText: "Yelp", source: "curated", sourceId: "curated-knuckleheads", lastSeen: now(), isActive: 1 },
    { venue: "Soapbox Sessions @ Durty Nelly's", city: "Costa Mesa", address: "2915 Red Hill Ave G101, Costa Mesa, CA 92626", lat: 33.6694, lng: -117.9042, day: "Wednesday", time: "7:00 PM (sign-ups 6:30 PM)", type: "Mixed", details: "Mixed mic: music, comedy, spoken word. 5-min sets, free.", signup: "In-person sign-up 6:30 PM", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-soapbox", lastSeen: now(), isActive: 1 },
    { venue: "Open Mic @ OC Music & Dance", city: "Irvine", address: "14351 Culver Dr #E, Irvine, CA 92604", lat: 33.6846, lng: -117.8265, day: "Thursday", time: "Check schedule", type: "Music", details: "Family-friendly. Singing, guitar, ukulele, piano, poetry, improv. 10-min sets. Free.", signup: "First come, first served", link: "https://www.meetup.com/open-mic-night-at-oc-music-and-dance/", linkText: "Meetup", source: "curated", sourceId: "curated-ocmusic", lastSeen: now(), isActive: 1 },
    { venue: "The Wayfarer", city: "Costa Mesa", address: "1650 Newport Blvd, Costa Mesa, CA 92627", lat: 33.6285, lng: -117.9273, day: "Wednesday", time: "7:00 PM", type: "Music", details: "Bi-monthly music open mic. 3-song limit. Check social for dates.", signup: "In-person sign-up ~6:30 PM", link: "https://www.thewayfarer.com", linkText: "Website", source: "curated", sourceId: "curated-wayfarer", lastSeen: now(), isActive: 1 },
    { venue: "Alta Coffee", city: "Newport Beach", address: "506 31st St, Newport Beach, CA 92663", lat: 33.6127, lng: -117.9309, day: "Tuesday", time: "8:00 PM", type: "Music", details: "Casual locals' haunt. Contact owner John Carrillo to sign up.", signup: "Contact owner", link: "#", linkText: "Info", source: "curated", sourceId: "curated-alta", lastSeen: now(), isActive: 1 },
    { venue: "The Harp Inn", city: "Costa Mesa", address: "130 E 17th St Ste A, Costa Mesa, CA 92627", lat: 33.6502, lng: -117.9103, day: "Monday", time: "8:00 PM", type: "Music", details: "Irish pub. Large space. Casual, unpretentious vibe.", signup: "First come, first served", link: "#", linkText: "Info", source: "curated", sourceId: "curated-harp", lastSeen: now(), isActive: 1 },
    { venue: "Mystic Water Kava Bar", city: "Huntington Beach", address: "Huntington Beach, CA", lat: 33.6591, lng: -117.9992, day: "Tuesday", time: "7:00 PM – 10:00 PM", type: "Music", details: "Open mic at the kava bar. Relaxed setting.", signup: "In-person", link: "https://locallivemusic.us", linkText: "LiveMusic.us", source: "curated", sourceId: "curated-mystic", lastSeen: now(), isActive: 1 },
    { venue: "Den Cafe OC", city: "Santa Ana", address: "125 N Broadway Ste D, Santa Ana, CA 92701", lat: 33.7469, lng: -117.8677, day: "Friday", time: "6:00 PM (sign-ups 5:30 PM)", type: "Music", details: "Artist Village vibes. Spoken word and poetry also welcome. Free.", signup: "Sign-ups 5:30 PM", link: "https://www.dencafeoc.com/calendar", linkText: "Calendar", source: "curated", sourceId: "curated-dencafe", lastSeen: now(), isActive: 1 },
    { venue: "Powerful Voices Open Mic", city: "Laguna Niguel", address: "La Veta, Laguna Niguel, CA", lat: 33.5225, lng: -117.7075, day: "Monthly", time: "5:00 PM (Thu, check Eventbrite)", type: "Mixed", details: "Live music, comedy, poetry & more.", signup: "Eventbrite", link: "https://www.eventbrite.com/d/ca--laguna-beach/open-mic/", linkText: "Eventbrite", source: "curated", sourceId: "curated-powerful", lastSeen: now(), isActive: 1 },
    { venue: "Late Night Mic @ Proof Bar", city: "Santa Ana", address: "215 N Broadway, Santa Ana, CA 92701", lat: 33.7464, lng: -117.8681, day: "Monday", time: "10:00 PM (doors 9:30 PM)", type: "Comedy", details: "5-min sets. Lottery. Free, no cover.", signup: "Lottery", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-proofbar-late", lastSeen: now(), isActive: 1 },
    { venue: "Laughs Underground @ Proof Bar", city: "Santa Ana", address: "215 N Broadway, Santa Ana, CA 92701", lat: 33.7464, lng: -117.8681, day: "Thursday", time: "9:00 PM (sign-ups 7:30 PM)", type: "Comedy", details: "3-min sets. Free. Booked spots 8–9 PM, then open.", signup: "Sign-up list 7:30 PM", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-proofbar-laughs", lastSeen: now(), isActive: 1 },
    { venue: "The Blend Mic @ Provisions Cafe", city: "Orange", address: "143 N Glassell St, Orange, CA 92866", lat: 33.7878, lng: -117.8531, day: "Tuesday", time: "7:00 PM (sign-ups 6:30 PM)", type: "Mixed", details: "5-min sets. 1 item min. List capped at 20.", signup: "In-person list, cap 20", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-blend", lastSeen: now(), isActive: 1 },
    { venue: "Asylum Brewing", city: "Anaheim", address: "180 W Elm St Unit A, Anaheim, CA 92805", lat: 33.8352, lng: -117.9145, day: "Monday", time: "8:00 PM (sign-ups 7:30 PM)", type: "Comedy", details: "2nd & 4th Mondays. 5-min sets. Free.", signup: "In-person 7:30 PM", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-asylum", lastSeen: now(), isActive: 1 },
    { venue: "Tequila Tuesdays @ Blarney Stone", city: "Fountain Valley", address: "11761 Edinger Ave, Fountain Valley, CA 92708", lat: 33.7131, lng: -117.9543, day: "Tuesday", time: "9:00 PM (sign-ups 8:30 PM)", type: "Comedy", details: "5-min free OR 7-min with 1 item purchase.", signup: "In-person list 8:30 PM", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-blarney", lastSeen: now(), isActive: 1 },
    { venue: "Max Blooms Cafe Noir", city: "Fullerton", address: "220 N Malden Ave, Fullerton, CA 92832", lat: 33.8708, lng: -117.9233, day: "Wednesday", time: "8:00 PM – 10:00 PM", type: "Mixed", details: "1940's noir décor. Music, comedy, spoken word. Intimate venue.", signup: "In-person", link: "#", linkText: "Info", source: "curated", sourceId: "curated-maxblooms", lastSeen: now(), isActive: 1 },
    { venue: "Larry's Pizza", city: "Fullerton", address: "926 W Orangethorpe Ave, Fullerton, CA 92833", lat: 33.8691, lng: -117.9389, day: "Tuesday", time: "7:30 PM (sign-ups 7:00 PM)", type: "Comedy", details: "5-min sets. 1 item min. Host: Zero Rimpson.", signup: "In-person 7:00 PM", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-larrys", lastSeen: now(), isActive: 1 },
    { venue: "The Night Owl", city: "Fullerton", address: "Fullerton, CA", lat: 33.8703, lng: -117.9255, day: "Tuesday", time: "6:30 PM", type: "Music", details: "1-song limit. Music open mic.", signup: "In-person 6:00 PM", link: "https://locallivemusic.us", linkText: "LiveMusic.us", source: "curated", sourceId: "curated-nightowl", lastSeen: now(), isActive: 1 },
    { venue: "AMBTN Barber Open Mic", city: "Fullerton", address: "401 W Commonwealth Ave, Fullerton, CA 92832", lat: 33.8698, lng: -117.9301, day: "Monday", time: "7:30 PM (sign-ups 7:00 PM)", type: "Comedy", details: "2nd & 4th Mondays. 5-min sets. Free. Cap 15. Taco stand!", signup: "In-person list 7:00 PM, cap 15", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-ambtn", lastSeen: now(), isActive: 1 },
    { venue: "Gypsy Den", city: "Anaheim", address: "211 W Center St Promenade, Anaheim, CA 92805", lat: 33.8330, lng: -117.9157, day: "Wednesday", time: "8:00 PM", type: "Music", details: "Bohemian café. Kid-friendly. Supportive crowd.", signup: "Contact venue", link: "#", linkText: "Info", source: "curated", sourceId: "curated-gypsyden", lastSeen: now(), isActive: 1 },
    { venue: "Roxanne's", city: "Long Beach", address: "1115 E Wardlow Rd, Long Beach, CA 90807", lat: 33.8067, lng: -118.1530, day: "Monday", time: "6:00 PM (sign-ups 5:30 PM)", type: "Mixed", details: "5-min sets. Free. Mixed mic. Host: Shybutflyy.", signup: "In-person list 5:30 PM", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-roxannes", lastSeen: now(), isActive: 1 },
    { venue: "DiPiazza's", city: "Long Beach", address: "5205 Pacific Coast Hwy, Long Beach, CA 90804", lat: 33.7761, lng: -118.1450, day: "Tuesday", time: "8:30 PM (sign-ups 7:45 PM)", type: "Mixed", details: "Showcase + lottery spots. 5-min sets. Free. Mixed mic.", signup: "In-person 7:45 PM", link: "#", linkText: "Info", source: "curated", sourceId: "curated-dipiazzas", lastSeen: now(), isActive: 1 },
    { venue: "Viento y Agua", city: "Long Beach", address: "4007 E 4th St, Long Beach, CA 90814", lat: 33.7721, lng: -118.1449, day: "Thursday", time: "8:00 PM", type: "Music", details: "Cozy café and art gallery. 1-song limit. Poets and musicians.", signup: "In-person 7:30 PM", link: "#", linkText: "Info", source: "curated", sourceId: "curated-viento", lastSeen: now(), isActive: 1 },
    { venue: "Green Room Mic", city: "Long Beach", address: "1735 E 7th St, Long Beach, CA 90813", lat: 33.7718, lng: -118.1710, day: "Thursday", time: "7:00 PM (sign-ups 6:30 PM)", type: "Comedy", details: "5-min sets. Free. 21+. Host: Eddie Diaz.", signup: "In-person list 6:30 PM", link: "https://www.orangecountystandup.com/socal-open-mic-list", linkText: "Info", source: "curated", sourceId: "curated-greenroom", lastSeen: now(), isActive: 1 },
    { venue: "Bogarts", city: "Seal Beach", address: "Seal Beach, CA", lat: 33.7414, lng: -118.1059, day: "Tuesday", time: "6:00 PM", type: "Music", details: "2–3 songs per performer. Music open mic.", signup: "In-person 5:30 PM", link: "#", linkText: "Info", source: "curated", sourceId: "curated-bogarts", lastSeen: now(), isActive: 1 },
    { venue: "Grand Comedy Club", city: "El Cajon", address: "351 W Main St, El Cajon, CA 92020", lat: 32.7949, lng: -116.9622, day: "Weekly", time: "7:00 PM (sign-ups 6:30 PM)", type: "Comedy", details: "Free (3min) or $5 with drink ticket (5min). San Diego area.", signup: "In-person 6:30 PM", link: "#", linkText: "Info", source: "curated", sourceId: "curated-grandcomedy", lastSeen: now(), isActive: 1 },
    { venue: "1st Street Bar", city: "Encinitas", address: "Encinitas, CA", lat: 33.0370, lng: -117.2920, day: "Tuesday", time: "8:00 PM", type: "Music", details: "Open mic hosted by Jay Cain. Every Tuesday.", signup: "In-person", link: "#", linkText: "Info", source: "curated", sourceId: "curated-1ststreet", lastSeen: now(), isActive: 1 },
    { venue: "The Template", city: "San Diego", address: "San Diego, CA", lat: 32.7157, lng: -117.1611, day: "Tuesday", time: "6:30 PM – 9:00 PM", type: "Music", details: "San Diego open mic.", signup: "In-person", link: "#", linkText: "Info", source: "curated", sourceId: "curated-template", lastSeen: now(), isActive: 1 },
  ];

  for (const mic of CURATED) {
    mic.distance = calcDistance(mic.lat, mic.lng);
    storage.upsertOpenMic(mic);
  }

  console.log(`Seeded ${CURATED.length} curated venues`);
}

// ═══════════════════════════════════════════════════
// MAIN FEED RUNNER
// ═══════════════════════════════════════════════════
export async function runAllFeeds(): Promise<{
  eventbrite: { found: number; added: number };
  songkick: { found: number; added: number };
  ocstandup: { found: number; added: number };
  locallivemusic: { found: number; added: number };
  facebook: { found: number; added: number };
  totalActive: number;
}> {
  console.log(`[${new Date().toLocaleTimeString()}] Running all feeds...`);

  const [eventbrite, songkick, ocstandup, locallivemusic, facebook] = await Promise.allSettled([
    fetchEventbrite(),
    fetchSongkick(),
    fetchOCStandup(),
    fetchLocalLiveMusic(),
    fetchFacebookGroup(),
  ]);

  const eb = eventbrite.status === "fulfilled" ? eventbrite.value : { found: 0, added: 0 };
  const sk = songkick.status === "fulfilled" ? songkick.value : { found: 0, added: 0 };
  const oc = ocstandup.status === "fulfilled" ? ocstandup.value : { found: 0, added: 0 };
  const ll = locallivemusic.status === "fulfilled" ? locallivemusic.value : { found: 0, added: 0 };
  const fb = facebook.status === "fulfilled" ? facebook.value : { found: 0, added: 0 };

  // Log overall result
  const totalActive = storage.getActiveOpenMics().length;

  for (const [source, result] of [["eventbrite", eb], ["songkick", sk], ["ocstandup", oc], ["locallivemusic", ll], ["facebook", fb]] as const) {
    storage.addFeedLog({
      source: source as string,
      status: "success",
      eventsFound: result.found,
      newEvents: result.added,
      message: `Found ${result.found}, added/updated ${result.added}`,
      timestamp: now(),
    });
  }

  console.log(`[${new Date().toLocaleTimeString()}] Feed complete: ${totalActive} total active mics`);

  return { eventbrite: eb, songkick: sk, ocstandup: oc, locallivemusic: ll, facebook: fb, totalActive };
}
