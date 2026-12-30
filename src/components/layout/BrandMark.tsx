/** 与浏览器标签共用矢量标识，避免依赖系统字形。 */
export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/favicon.svg?v=3" width={size} height={size} alt="" className="ink-mark" />
  );
}
