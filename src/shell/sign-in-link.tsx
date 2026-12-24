import { Link, useLocation } from "@tanstack/react-router";
import type { ComponentProps } from "react";

/** Leads to the sign-in page, and from there back to this one. */
export function SignInLink(props: ComponentProps<"a">) {
  const { href } = useLocation();
  return <Link {...props} to="/sign-in" search={{ next: href }} />;
}
