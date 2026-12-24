import { createFileRoute } from "@tanstack/react-router";

import { profileTab } from "#/features/people/profile-tab.tsx";

export const Route = createFileRoute("/_app/$handle/_profile/reposts")(profileTab("reposts"));
