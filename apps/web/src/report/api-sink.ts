import type { ApiClient } from "../api/client";
import { jsonInit } from "../api/client";
import type { Report, ReportSink } from "./report";

/** Sends a report to the API. A failure throws, so the dialog says it failed: no retry. */
export function apiReportSink(api: ApiClient): ReportSink {
  return {
    async send(report: Report) {
      const res = await api.request("/reports", jsonInit("POST", report));
      if (!res.ok) throw new Error(`report failed: ${res.status}`);
    },
  };
}
