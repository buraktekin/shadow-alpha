import { Suspense } from "react";
import { PaperBuilder } from "@/components/PaperBuilder";

export const metadata = { title: "Paper test $1,000 · shadow-alpha" };

export default function PaperPage() {
  return (
    <Suspense>
      <PaperBuilder />
    </Suspense>
  );
}
