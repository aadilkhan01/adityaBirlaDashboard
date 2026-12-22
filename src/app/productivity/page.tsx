import Dashboard from "@/components/Dashboard";

export const metadata = { title: "Kiln Intelligence — Productivity" };

export default function ProductivityPage() {
  return <Dashboard pipe="prod" />;
}
