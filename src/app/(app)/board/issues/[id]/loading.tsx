import { Block, Line, Skeleton } from "@/components/skeleton";
import { BoxSkeleton, ChipSkeleton } from "../../../skeletons";

/** An issue: title, digest and reports all come from the database. */
export default function Loading() {
  return (
    <Skeleton className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Line w="100%" className="min-h-11 w-40 text-[15px] leading-[44px]" />
          <Line w="75%" className="text-[28px] leading-[34px] sm:text-[36px] sm:leading-[42px]" />
          <div className="flex gap-3">
            <ChipSkeleton />
            <Line w="100%" className="w-40 text-[14px] leading-5" />
          </div>
        </div>
        <BoxSkeleton lines={4} />
        <div className="flex flex-col gap-3">
          <Line w="25%" className="text-[20px] leading-[26px]" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
              <ChipSkeleton w="w-24" />
              <Line w="95%" />
              <Line w="60%" />
            </div>
          ))}
        </div>
      </div>
      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <div className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
          <Line w="60%" className="text-[20px] leading-[26px]" />
          <Block className="h-12 rounded-md" />
          <Block className="h-12 rounded-md" />
          <Block className="h-12 rounded-md" />
        </div>
      </aside>
    </Skeleton>
  );
}
