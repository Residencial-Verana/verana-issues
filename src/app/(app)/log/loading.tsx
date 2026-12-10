import { Block, Line, Skeleton } from "@/components/skeleton";
import { LogCheckIntro, LogIntro } from "../intros";
import { ChipSkeleton } from "../skeletons";

export default function Loading() {
  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <LogIntro />
        <Skeleton className="flex flex-col gap-6">
          <div className="flex flex-col gap-2 rounded-md border border-line bg-surface px-5 py-4">
            <div className="flex items-center gap-3">
              <Line w="100%" className="w-28 text-[17px] leading-6" />
              <ChipSkeleton w="w-24" />
              <ChipSkeleton w="w-24" />
            </div>
            <Line w="90%" className="text-[14px] leading-5" />
          </div>
          <ol className="flex flex-col border-t border-line">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="flex flex-col gap-2 border-b border-line py-4">
                <div className="flex items-center gap-3">
                  <ChipSkeleton w="w-24" />
                  <Line w="100%" className="w-48 text-[14px] leading-5" />
                </div>
                <Line w={i % 2 ? "70%" : "85%"} />
                <Line w="100%" className="w-32 text-[14px] leading-5" />
              </li>
            ))}
          </ol>
        </Skeleton>
      </div>
      <aside className="order-first flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-md border border-line bg-surface p-5 lg:order-none">
        <LogCheckIntro />
        <Skeleton>
          <Block className="h-12 w-60 rounded-md" />
        </Skeleton>
      </aside>
    </div>
  );
}
