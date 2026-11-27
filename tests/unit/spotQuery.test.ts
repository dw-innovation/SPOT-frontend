import { describe, expect, it } from "vitest";

import {
  addRuleOrGroup,
  removeRuleOrGroup,
  switchOperatorAtPath,
  updateNodeDisplayName,
  updateRuleValue,
} from "@/lib/spotQuery";
import { SpotQuery } from "@/types/spotQuery";

// The NLP API leaves out objects it finds no tags for, so ids can skip:
// here the nodes are 0 and 2, at positions 0 and 1.
const gappedQuery = (): SpotQuery => ({
  area: { type: "bbox", bbox: [7.0, 50.0, 7.1, 50.1] },
  edges: [{ source: 0, target: 2, type: "distance", value: "100 m" }],
  nodes: [
    {
      id: 0,
      type: "nwr",
      name: "cafe",
      display_name: "cafes",
      filters: [{ key: "amenity", operator: "=", value: "cafe" }],
    },
    {
      id: 2,
      type: "nwr",
      name: "park",
      display_name: "parks",
      filters: [
        {
          and: [
            { key: "leisure", operator: "=", value: "park" },
            { key: "access", operator: "=", value: "yes" },
          ],
        },
      ],
    },
  ],
});

describe("FE5: the editor finds an object by its id", () => {
  it("renames the object with that id, not the one at that position", () => {
    const query = updateNodeDisplayName(gappedQuery(), 2, "green space");
    expect(query.nodes.map((n) => n.name)).toEqual(["cafe", "green space"]);
    expect(query.nodes).toHaveLength(2);
  });

  it("changes a rule of the object with that id", () => {
    const query = updateRuleValue(gappedQuery(), 2, "filters[0].and[1]", "value", "public");
    expect(query.nodes[1].filters).toEqual([
      {
        and: [
          { key: "leisure", operator: "=", value: "park" },
          { key: "access", operator: "=", value: "public" },
        ],
      },
    ]);
    expect(query.nodes[0]).toEqual(gappedQuery().nodes[0]);
    expect(query.nodes).toHaveLength(2);
  });

  it("adds and removes rules on the object with that id", () => {
    const rule = { key: "name", operator: "=", value: "Rheinaue" };
    const added = addRuleOrGroup(gappedQuery(), 2, "filters[0].and", rule);
    expect(added.nodes).toHaveLength(2);
    expect((added.nodes[1].filters[0] as { and: unknown[] }).and).toHaveLength(3);

    const removed = removeRuleOrGroup(gappedQuery(), 2, "filters[0].and[0]");
    expect(removed.nodes[1].filters).toEqual([
      { and: [{ key: "access", operator: "=", value: "yes" }] },
    ]);
    expect(removed.nodes[0]).toEqual(gappedQuery().nodes[0]);
  });

  it("switches AND/OR on the object with that id", () => {
    const query = switchOperatorAtPath(gappedQuery(), 2, "filters[0].and");
    expect(Object.keys(query.nodes[1].filters[0])).toEqual(["or"]);
    expect(query.nodes).toHaveLength(2);
  });

  it("leaves the query as it is for an id that is not there", () => {
    const query = gappedQuery();
    expect(updateNodeDisplayName(query, 1, "x")).toEqual(gappedQuery());
    expect(updateRuleValue(query, 1, "filters[0]", "value", "x")).toEqual(gappedQuery());
    expect(addRuleOrGroup(query, 1, "filters", { and: [] })).toEqual(gappedQuery());
    expect(removeRuleOrGroup(query, 1, "filters[0]")).toEqual(gappedQuery());
    expect(switchOperatorAtPath(query, 1, "filters[0].and")).toEqual(gappedQuery());
  });

  it("does not change the query it was given", () => {
    const query = gappedQuery();
    updateRuleValue(query, 2, "filters[0].and[1]", "value", "public");
    updateNodeDisplayName(query, 2, "green space");
    expect(query).toEqual(gappedQuery());
  });
});
