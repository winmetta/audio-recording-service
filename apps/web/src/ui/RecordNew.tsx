import { useEffect, useState } from "react";
import { useApi } from "../api/client";
import type { RequestView } from "../api/types";
import { useLocale } from "../i18n/LocaleProvider";
import { HOME, navigate } from "../route";
import { TakeFlow } from "./TakeFlow";

interface Props {
  requestId: string;
  /** The request the person just opened from the list, so no reload is needed. */
  opened: RequestView | null;
  onReport: (errorCode?: string, requestId?: string) => void;
}

/**
 * The screen at `/record/new/<request id>`: agreement, recorder and send for
 * one of the person's own requests. Opened by address, it loads the request
 * itself; a request that is not theirs sends them back to the list.
 */
export function RecordNew({ requestId, opened, onReport }: Props) {
  const { t } = useLocale();
  const api = useApi();
  const [request, setRequest] = useState<RequestView | null>(
    opened?.id === requestId ? opened : null,
  );

  useEffect(() => {
    if (request) return;
    let live = true;
    void (async () => {
      const res = await api.request<RequestView[]>("/requests?view=mine");
      const found = res.ok ? res.data?.find((r) => r.id === requestId) : null;
      if (!live) return;
      if (found) setRequest(found);
      else navigate(HOME, { replace: true });
    })();
    return () => {
      live = false;
    };
  }, [api, request, requestId]);

  if (!request)
    return (
      <p role="status" className="text-muted">
        {t("home.loading")}
      </p>
    );
  return (
    <TakeFlow
      request={request}
      onDone={() => navigate(HOME)}
      onReport={onReport}
    />
  );
}
