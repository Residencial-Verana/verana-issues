import { Skeleton } from "@/components/skeleton";
import { BoardIntro } from "../intros";
import { CardSkeleton } from "../skeletons";

export default function Loading() {
  return (
    <div className="flex flex-col gap-10">
      <BoardIntro />
      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] leading-[26px] font-bold">Problemas abiertos</h2>
        <Skeleton className="flex flex-col gap-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </Skeleton>
      </section>
    </div>
  );
}
