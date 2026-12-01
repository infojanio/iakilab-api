import { IssueReportUseCase } from '../reports/issue-report.js'

export function makeIssueReportUseCase(
  ...dependencies: ConstructorParameters<typeof IssueReportUseCase>
) {
  return new IssueReportUseCase(...dependencies)
}
