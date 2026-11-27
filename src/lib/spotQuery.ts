import type { MultiPolygon, Polygon } from "geojson";
import _ from "lodash";

import { SpotQuery } from "@/types/spotQuery";

export const updateSearchGeometry = (
  spotQuery: SpotQuery,
  value: Polygon | MultiPolygon
): SpotQuery => {
  if (spotQuery.area.type === "area") {
    return {
      ...spotQuery,
      area: {
        ...spotQuery.area,
        geometry: value,
      },
    };
  }
  return spotQuery;
};

export const updateSearchBbox = (
  spotQuery: SpotQuery,
  value: number[]
): SpotQuery => ({
  ...spotQuery,
  area: {
    ...spotQuery.area,
    type: "bbox",
    bbox: value,
  },
});

export const updateSearchAreaName = (
  spotQuery: SpotQuery,
  value: string
): SpotQuery => {
  if (spotQuery.area.type === "area") {
    return {
      ...spotQuery,
      area: {
        ...spotQuery.area,
        value: value,
      },
    };
  } else {
    return spotQuery;
  }
};

// The path of the node with this id. Ids are not positions: the NLP API
// leaves out objects it finds no tags for, so ids can run 0, 2. Undefined
// when no node has the id.
const nodePath = (
  spotQuery: SpotQuery,
  nodeId: number,
  pathString?: string
): string | undefined => {
  const index = spotQuery.nodes.findIndex((node) => node.id === nodeId);
  if (index < 0) return undefined;
  return pathString ? `nodes[${index}].${pathString}` : `nodes[${index}]`;
};

export const updateNodeDisplayName = (
  spotQuery: SpotQuery,
  nodeId: number,
  displayName: string
): SpotQuery => {
  const fullPath = nodePath(spotQuery, nodeId, "name");
  if (!fullPath) return spotQuery;
  const clonedSpotQuery = _.cloneDeep(spotQuery);
  _.set(clonedSpotQuery, fullPath, displayName);

  return clonedSpotQuery;
};

export const addRuleOrGroup = (
  spotQuery: SpotQuery,
  nodeId: number,
  pathString: string,
  newObject: object
): SpotQuery => {
  const fullPath = nodePath(spotQuery, nodeId, pathString);
  if (!fullPath) return spotQuery;
  const clonedSpotQuery = _.cloneDeep(spotQuery);

  const arrayAtPath = _.get(clonedSpotQuery, fullPath);

  if (!Array.isArray(arrayAtPath)) {
    _.set(clonedSpotQuery, fullPath, [newObject]);
  } else {
    arrayAtPath.push(newObject);
  }

  return clonedSpotQuery;
};

export const removeRuleOrGroup = (
  spotQuery: SpotQuery,
  nodeId: number,
  pathString: string
): SpotQuery => {
  const fullPath = nodePath(spotQuery, nodeId, pathString);
  if (!fullPath) return spotQuery;
  const clonedSpotQuery = _.cloneDeep(spotQuery);

  const pathArray = _.toPath(fullPath);

  let parentPath = pathArray.slice(0, -1).join(".");
  let lastPathElement = pathArray[pathArray.length - 1];

  if (lastPathElement === "and" || lastPathElement === "or") {
    parentPath = pathArray.slice(0, -2).join(".");

    lastPathElement = pathArray[pathArray.length - 2];
  }
  const index = parseInt(lastPathElement, 10);

  const parent = _.get(clonedSpotQuery, parentPath);

  if (Array.isArray(parent) && !isNaN(index)) {
    parent.splice(index, 1);
    _.set(clonedSpotQuery, parentPath, parent);
  }

  return clonedSpotQuery;
};

// Turns an "and" group into an "or" group or back, in place. `pathString`
// ends with the group's operator, e.g. "filters[0].and[1].or".
export const switchOperatorAtPath = (
  spotQuery: SpotQuery,
  nodeId: number,
  pathString: string
): SpotQuery => {
  const fullPath = nodePath(spotQuery, nodeId, pathString);
  if (!fullPath) return spotQuery;

  const pathArray = _.toPath(fullPath);
  const operator = pathArray[pathArray.length - 1];
  if (operator !== "and" && operator !== "or") return spotQuery;

  const groupPath = pathArray.slice(0, -1);
  const elements = _.get(spotQuery, fullPath);
  if (!Array.isArray(elements)) return spotQuery;

  // Replace the group object where it stands. Removing it and writing the
  // switched operator at the same index merged it into the next element
  // whenever the group was not the last one.
  const switchedOperator = operator === "and" ? "or" : "and";
  const clonedSpotQuery = _.cloneDeep(spotQuery);
  _.set(clonedSpotQuery, groupPath, {
    [switchedOperator]: _.cloneDeep(elements),
  });

  return clonedSpotQuery;
};

export const updateRuleValue = (
  spotQuery: SpotQuery,
  nodeId: number,
  pathString: string,
  keyToUpdate: string,
  newValue: any
): SpotQuery => {
  const fullPath = nodePath(spotQuery, nodeId, `${pathString}.${keyToUpdate}`);
  if (!fullPath) return spotQuery;
  const clonedSpotQuery = _.cloneDeep(spotQuery);
  _.set(clonedSpotQuery, fullPath, newValue);

  return clonedSpotQuery;
};
