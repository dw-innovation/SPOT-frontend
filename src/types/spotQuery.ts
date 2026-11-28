import type { Geometry, MultiPolygon, Polygon } from "geojson";

export type LogicOperator = "and" | "or";

export interface LogicFilter {
  and?: FilterNode[];
  or?: FilterNode[];
}

export type Filter = {
  key: string;
  value: string;
  operator: "=" | "<" | ">" | "~";
  name?: string;
};

export type FilterNode = Filter | LogicFilter;

export type Cluster = {
  id: number;
  filters: FilterNode[];
  type: "cluster";
  minPoints: number;
  maxDistance: string;
  name: string;
  display_name: string;
};

export type NWR = {
  id: number;
  filters: FilterNode[];
  type: "nwr";
  name: string;
  display_name: string;
};

export type ContainsRelation = {
  id: number;
  source: number;
  target: number;
  type: "contains";
};

export type DistanceRelation = {
  source: number;
  target: number;
  type: "distance";
  value: string;
};

/** imr.v2 (CAP-c6): the two objects meet or cross (a street and the river it crosses); no direction. */
export type IntersectsRelation = {
  source: number;
  target: number;
  type: "intersects";
};

export type Edge = ContainsRelation | DistanceRelation | IntersectsRelation;

export type Node = Cluster | NWR;

export type Area = {
  type: "area";
  value: string;
  geometry?: Polygon | MultiPolygon;
};

export type Bbox = {
  type: "bbox";
  bbox: number[];
};

/** imr.v2 (CAP-c3): everything within `radius` of a point; `center` ([lon, lat]) once looked up. */
export type Circle = {
  type: "circle";
  value: string;
  radius: string;
  center?: number[];
};

/** imr.v2: everything within `radius` of a line (a road, a river); `geometry` once looked up. */
export type Along = {
  type: "along";
  value: string;
  radius: string;
  geometry?: Geometry;
};

/** imr.v2: several areas at once; an object in any of them is found. */
export type Areas = {
  type: "areas";
  areas: (Area | Circle | Along)[];
};

export type SearchArea = Area | Bbox | Circle | Along | Areas;

export interface SpotQuery {
  area: SearchArea;
  nodes: (Cluster | NWR)[];
  edges: Edge[];
}
