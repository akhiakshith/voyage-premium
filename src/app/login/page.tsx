// FILE: src/app/login/page.tsx

import type { Metadata } from "next";
import AuthExperience from "./AuthExperience";
export const metadata: Metadata = { title: "Sign in to VOYAGE", description: "Sign in or create your VOYAGE account." };
export default function LoginPage() { return <AuthExperience />; }
