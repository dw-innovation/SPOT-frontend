// The search area the map draws after a search: the frontend's own outline
// or box, so the query API can answer without echoing the outline
// (RESPONSE_AREA=summary, QA21); its answer is only the fallback.

import { flexibleAreaShape, isFlexibleArea } from "@/lib/areaResolve";
import { SpotQuery } from "@/types/spotQuery";

type Shape = Record<string, unknown>;

const isBox = (box: unknown): box is number[] =>
  Array.isArray(box) &&
  box.length === 4 &&
  box.every((value) => typeof value === "number" && Number.isFinite(value));

/**
 * A box as a polygon. A box across the date line (west edge east of the east
 * edge, as the map's wrapped bounds give it) is drawn eastwards past 180, the
 * way the map shows it, instead of around the other side of the world.
 */
export const boxShape = (box: number[]): Shape => {
  const [west, south, rawEast, north] = box;
  const east = rawEast < west ? rawEast + 360 : rawEast;
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [west, south],
          [east, south],
          [east, north],
          [west, north],
          [west, south],
        ],
      ],
    },
    properties: {},
  };
};

const outline = (geometry: unknown): Shape | null => {
  if (typeof geometry === "string") {
    try {
      return outline(JSON.parse(geometry));
    } catch {
      return null;
    }
  }
  return geometry && typeof geometry === "object" ? (geometry as Shape) : null;
};

/**
 * What to draw as the search area: the outline or box the search was sent
 * with; else what the query API answered (`full`: the outline as JSON text,
 * or the box; `summary`: only the bounds); null when neither has a shape.
 */
export const searchAreaShape = (
  sent: SpotQuery["area"] | undefined,
  answered: unknown
): Shape | null => {
  if (sent?.type === "area" && sent.geometry) return outline(sent.geometry);
  if (sent?.type === "bbox" && isBox(sent.bbox)) return boxShape(sent.bbox);

  const area = (answered ?? {}) as { type?: string; bbox?: unknown; geometry?: unknown; outline?: unknown };
  // a circle, a band along a line, several areas (CAP-c3): the outline the query
  // API searched (`full`), else drawn here from what was sent
  if (isFlexibleArea(sent)) {
    const searched = outline(area.outline);
    if (searched) return searched;
    const drawn = sent ? flexibleAreaShape(sent) : null;
    if (drawn) return drawn as unknown as Shape;
  }
  const drawn = area.type === "area" ? outline(area.geometry) : null;
  if (drawn) return drawn;
  return isBox(area.bbox) ? boxShape(area.bbox) : null;
};
