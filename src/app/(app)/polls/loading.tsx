import { Line, Skeleton } from "@/components/skeleton";
import { PollsIntro } from "../intros";
import { ClosedPollSkeleton, PollCardSkeleton } from "../skeletons";

export default function Loading() {
  return (
    <div className="flex max-w-[760px] flex-col gap-8">
      <PollsIntro />
      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] leading-[26px] font-bold">Ahora</h2>
        <Skeleton>
          <PollCardSkeleton />
        </Skeleton>
      </section>
      <Skeleton className="flex flex-col gap-4">
        <Line w="20%" className="text-[20px] leading-[26px]" />
        <ClosedPollSkeleton />
        <ClosedPollSkeleton />
      </Skeleton>
    </div>
  );
}
