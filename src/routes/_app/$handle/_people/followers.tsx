import { createFileRoute } from "@tanstack/react-router";

import { connections } from "#/features/people/connections.tsx";

export const Route = createFileRoute("/_app/$handle/_people/followers")(connections("followers"));
