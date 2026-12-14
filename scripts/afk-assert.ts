export function createChecker() {
  const failed: string[] = [];
  let count = 0;
  return {
    check(label: string, ok: boolean) {
      count++;
      console.log(`${label}: ${ok}`);
      if (!ok) failed.push(label);
    },
    finish(pageErrors: string[], minChecks = 6) {
      console.log("页面报错:", pageErrors.length ? pageErrors.join("; ") : "无");
      if (count < minChecks) failed.push(`断言数量不足(${count} < ${minChecks})`);
      if (pageErrors.length > 0) failed.push(`页面报错(${pageErrors.length}): ${pageErrors.join("; ")}`);
      if (failed.length > 0) {
        console.error("AFK_ASSERT_FAILED:", failed.join(" | "));
        process.exitCode = 1;
      }
    },
  };
}
