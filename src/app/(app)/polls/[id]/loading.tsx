import { Block, Line, Skeleton } from "@/components/skeleton";
import { BoxSkeleton, ChipSkeleton } from "../../skeletons";

/** A poll page depends entirely on the poll: its shape only. */
export default function Loading() {
  return (
    <Skeleton className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <ChipSkeleton />
            <Line w="100%" className="w-60 text-[14px] leading-5" />
          </div>
          <Line w="80%" className="text-[28px] leading-[34px] sm:text-[36px] sm:leading-[42px]" />
          <Line w="60%" />
        </div>
        <div className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5">
          <Line w="75%" className="text-[20px] leading-[26px]" />
          <Block className="h-16 rounded-md" />
          <Block className="h-16 rounded-md" />
          <Block className="h-16 rounded-md" />
        </div>
      </div>
      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <BoxSkeleton lines={5} />
        <BoxSkeleton lines={2} />
      </aside>
    </Skeleton>
  );
}
