import AppShell from "@/components/layout/AppShell";
import HomeDashboard from "@/components/home/HomeDashboard";
import IntroExperience from "@/components/intro/IntroExperience";

export default function Home() {
  return (
    <IntroExperience>
      <AppShell>
        <HomeDashboard />
      </AppShell>
    </IntroExperience>
  );
}
