"use client";
import * as S from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-line bg-surface-2 transition data-[state=checked]:border-volt data-[state=checked]:bg-volt disabled:opacity-40",
        className,
      )}
      {...props}
    >
      <S.Thumb className="block size-5 translate-x-1 rounded-full bg-fg shadow transition data-[state=checked]:translate-x-6 data-[state=checked]:bg-black" />
    </S.Root>
  );
}
