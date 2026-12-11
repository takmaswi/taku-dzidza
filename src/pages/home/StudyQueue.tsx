import { useQuery } from "convex/react";
import { AlertCircle, BookOpen, CalendarCheck, Clock } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { api } from "../../../convex/_generated/api";
import { useCountUp, useFirstView } from "../../components/motion/hooks";
import { copy } from "../../copy/en";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface StudyQueueProps {
  notebooks: readonly { updatedAt: number }[] | undefined;
  /** How many things are on today's list, once it has loaded. */
  todayCount: number | undefined;
  todayOpen: boolean;
  onToday: () => void;
  now: number;
}

type Tile = { key: string; tone: string; label: string; n: number | undefined; Icon: typeof BookOpen };

function TileBody({ tile, first }: { tile: Tile; first: boolean }) {
  const shown = useCountUp(tile.n, first);
  const { Icon, label } = tile;
  return (
    <>
      <span className="queue-icon" aria-hidden="true">
        <Icon size={17} />
      </span>
      <span className="queue-label" aria-hidden="true">
        {label}
      </span>
      <span className="queue-num display-num" aria-hidden="true">
        {shown ?? "·"}
      </span>
    </>
  );
}

/**
 * The 2x2 study queue on Home: every notebook, today's list (the honey tile,
 * which opens the list on Home), notebooks touched in the last seven days and
 * weak topics. Numbers sit bottom right and count up the first time Home
 * opens in a visit; they show a dot until they load.
 */
export function StudyQueue({ notebooks, todayCount, todayOpen, onToday, now }: StudyQueueProps) {
  const t = copy.home.queue;
  const summary = useQuery(api.study.topics.summary);
  const first = useFirstView("home-queue");
  const active = notebooks?.filter((n) => now - n.updatedAt <= WEEK_MS).length;
  const named = (n: number | undefined, label: string) => (n === undefined ? label : t.label(n, label));
  const link = (tile: Tile, to: string): ReactNode => (
    <Link to={to} className={`queue-tile tone-${tile.tone}`} aria-label={named(tile.n, tile.label)} data-ripple>
      <TileBody tile={tile} first={first} />
    </Link>
  );
  const all: Tile = { key: "all", tone: "mist", label: t.all, n: notebooks?.length, Icon: BookOpen };
  const today: Tile = { key: "today", tone: "honey", label: t.today, n: todayCount, Icon: CalendarCheck };
  const recent: Tile = { key: "active", tone: "ultra", label: t.active, n: active, Icon: Clock };
  const weak: Tile = { key: "weak", tone: "matcha", label: t.weak, n: summary?.counts.weak, Icon: AlertCircle };
  return (
    <ul className="queue-tiles" data-testid="study-queue">
      <li>{link(all, "/notebooks")}</li>
      <li>
        <button
          type="button"
          className={`queue-tile tone-honey${todayOpen ? " open" : ""}`}
          aria-label={todayCount === undefined ? t.today : todayOpen ? copy.home.today.close : copy.home.today.open(todayCount)}
          aria-expanded={todayOpen}
          aria-controls="today-list"
          onClick={onToday}
          data-testid="today-tile"
          data-ripple
        >
          <TileBody tile={today} first={first} />
        </button>
      </li>
      <li>{link(recent, "/notebooks")}</li>
      <li>{link(weak, "/progress")}</li>
    </ul>
  );
}
