import { describe, expect, it } from "vitest";
import { inspectConnectionStats } from "./peer-connection";

function makeStatsReport(entries: Array<Record<string, unknown>>): RTCStatsReport {
  const map = new Map<string, Record<string, unknown>>();
  for (const e of entries) {
    map.set(String(e.id), e);
  }
  return map as unknown as RTCStatsReport;
}

describe("inspectConnectionStats", () => {
  it("detects direct peer-to-peer candidate pair and RTT", async () => {
    const report = makeStatsReport([
      { id: "tr1", type: "transport", selectedCandidatePairId: "cp1" },
      {
        id: "cp1",
        type: "candidate-pair",
        localCandidateId: "lc1",
        remoteCandidateId: "rc1",
        state: "succeeded",
        currentRoundTripTime: 0.014,
      },
      { id: "lc1", type: "local-candidate", candidateType: "host" },
      { id: "rc1", type: "remote-candidate", candidateType: "srflx" },
    ]);

    const summary = await inspectConnectionStats({
      getStats: async () => report,
    });

    expect(summary).toEqual({
      path: "direct",
      localCandidateType: "host",
      remoteCandidateType: "srflx",
      roundTripTimeMs: 14,
    });
  });

  it("detects TURN relay candidate pair", async () => {
    const report = makeStatsReport([
      { id: "tr1", type: "transport", selectedCandidatePairId: "cp1" },
      {
        id: "cp1",
        type: "candidate-pair",
        localCandidateId: "lc1",
        remoteCandidateId: "rc1",
        state: "succeeded",
        currentRoundTripTime: 0.082,
      },
      { id: "lc1", type: "local-candidate", candidateType: "relay" },
      { id: "rc1", type: "remote-candidate", candidateType: "srflx" },
    ]);

    const summary = await inspectConnectionStats({
      getStats: async () => report,
    });

    expect(summary).toEqual({
      path: "relay",
      localCandidateType: "relay",
      remoteCandidateType: "srflx",
      roundTripTimeMs: 82,
    });
  });
});
