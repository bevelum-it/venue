import type { Instrumentation } from "next";
import { sendErrorAlert } from "@/lib/alerts";

// Page errors arrive here; API errors are caught earlier, in handleApiError.
export const onRequestError: Instrumentation.onRequestError = (err, _request, context) =>
  sendErrorAlert(err, context.routePath);
