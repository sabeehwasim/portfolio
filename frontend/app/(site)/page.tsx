import { HomeContent } from "@/components/home/HomeContent";
import { deploymentEnv } from "@/lib/env";
import { PROJECTS } from "@/lib/projects";

export default function Home() {
  return <HomeContent env={deploymentEnv()} projects={PROJECTS} />;
}
