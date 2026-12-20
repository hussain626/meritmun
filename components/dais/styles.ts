/**
 * Shared class strings for the dais portal: the type scale from the dais
 * design, and the focus ring. Colours are the `--dais-*` tokens declared in
 * `app/dais/(portal)/dais.css`.
 */
export const daisType = {
  displayLg:
    "text-[30px]/[36px] tracking-[-0.5px] font-semibold md:text-[48px]/[54px] md:tracking-[-1px]",
  headlineLg: "text-[28px]/[34px] tracking-[-0.25px] font-semibold",
  headlineMd: "text-[22px]/[28px] tracking-[-0.15px] font-semibold",
  titleLg: "text-[18px]/[24px] font-medium",
  bodyMd: "text-[14px]/[21px] font-normal",
  labelLg: "text-[14px]/[20px] tracking-[0.1px] font-medium",
  labelSm: "text-[12px]/[16px] tracking-[0.4px] font-medium",
} as const;

export const daisFocus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dais-focus)";
