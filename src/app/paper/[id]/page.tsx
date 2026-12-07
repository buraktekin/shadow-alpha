import { PaperTracker } from "@/components/PaperTracker";

export const metadata = { title: "Paper test · shadow-alpha" };

export default async function TrackerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PaperTracker id={id} />;
}
