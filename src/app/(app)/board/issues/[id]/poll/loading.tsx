import { Block, Line, Skeleton } from "@/components/skeleton";
import { PollSetupIntro } from "../../../../intros";
import { BoxSkeleton } from "../../../../skeletons";

export default function Loading() {
  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton>
            <Line w="100%" className="w-48 text-[15px] leading-[44px]" />
          </Skeleton>
          <PollSetupIntro />
        </div>
        <Skeleton className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2">
            <Block className="h-10 flex-[1_1_150px] rounded-md" />
            <Block className="h-10 flex-[1_1_150px] rounded-md" />
            <Block className="h-10 flex-[1_1_150px] rounded-md" />
          </div>
          <div className="flex flex-col gap-5 rounded-md border border-line bg-surface p-5">
            <Line w="20%" className="text-[15px] leading-5" />
            <Block className="h-16 rounded-sm" />
            <Line w="25%" className="text-[20px] leading-[26px]" />
            <Block className="h-32 rounded-md" />
            <Block className="h-32 rounded-md" />
          </div>
        </Skeleton>
      </div>
      <Skeleton className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <BoxSkeleton lines={4} />
      </Skeleton>
    </div>
  );
}
