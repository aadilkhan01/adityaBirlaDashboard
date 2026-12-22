import { notFound } from "next/navigation";
import RecPage from "@/components/RecPage";

export default function Page({ params }: { params: { pipe: string } }) {
  if (params.pipe !== "power" && params.pipe !== "productivity") notFound();
  return <RecPage pipe={params.pipe === "power" ? "power" : "prod"} />;
}
