const { describe, it, expect } = require('@jest/globals');
const { generateHtmlReport } = require('@routejay/common/runner');

describe('HTML Report Generation', () => {
  it('should include all metadata in the HTML report', async () => {
    // Sample test results
    const mockResults = [
      {
        iterationIndex: 0,
        environment: 'production',
        results: [],
        summary: {
          totalRequests: 1,
          passedRequests: 1,
          failedRequests: 0,
          errorRequests: 0,
          skippedRequests: 0,
          totalAssertions: 0,
          passedAssertions: 0,
          failedAssertions: 0,
          totalTests: 0,
          passedTests: 0,
          failedTests: 0
        }
      }
    ];

    // Generate HTML using mock data
    const htmlString = generateHtmlReport({
      runnerResults: mockResults,
      version: 'v1.16.0',
      environment: 'production',
      runCompletionTime: '2024-01-15T14:30:45.123Z'
    });

    // Verify the HTML contains expected metadata structure
    ['Routejay run report', 'Finished', 'Environment', 'Duration', 'Average response', 'Data received'].forEach((text) => {
      expect(htmlString).toContain(text);
    });
  });

  it('should include skipped requests with parsing errors in the HTML report', async () => {
    const mockResults = [
      {
        iterationIndex: 0,
        results: [
          {
            test: {
              filename: 'invalid-request.bru'
            },
            request: {
              method: null,
              url: null,
              headers: null,
              data: null
            },
            response: {
              status: 'skipped',
              statusText: 'Unexpected token',
              data: null,
              responseTime: 0
            },
            error: 'Unexpected token',
            status: 'skipped',
            skipped: true,
            assertionResults: [],
            testResults: [],
            preRequestTestResults: [],
            postResponseTestResults: [],
            name: 'invalid-request.bru',
            path: 'invalid-request.bru',
            runDuration: 0
          }
        ],
        summary: {
          totalRequests: 1,
          passedRequests: 0,
          failedRequests: 0,
          errorRequests: 0,
          skippedRequests: 1,
          totalAssertions: 0,
          passedAssertions: 0,
          failedAssertions: 0,
          totalTests: 0,
          passedTests: 0,
          failedTests: 0
        }
      }
    ];

    const htmlString = generateHtmlReport({
      runnerResults: mockResults,
      version: 'v1.16.0',
      environment: null,
      runCompletionTime: '2024-01-15T14:30:45.123Z'
    });

    expect(htmlString).toContain('Request skipped');
    expect(htmlString).toContain('skippedRequests');
    expect(htmlString).toContain('result.response.status === \'skipped\'');
  });
});
