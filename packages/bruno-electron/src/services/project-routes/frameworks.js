const { readExpressRoutes } = require('./extractors/express');
const { readFastApiRoutes, readFlaskRoutes } = require('./extractors/python');
const { readSpringRoutes } = require('./extractors/spring');
const { readAspNetRoutes } = require('./extractors/aspnet');

/**
 * The backend frameworks whose routes can be read from source code. `isUsedBy` looks at the files that
 * name a project's dependencies. `completeDescription` says how the framework can publish a description
 * of its own, which knows bodies and parameters that reading the code cannot: either the address where a
 * running server serves it, or the package that would make it do so.
 */

const named = (manifests, fileName, pattern) => manifests.some((file) => fileName.test(file.path.split('/').pop()) && pattern.test(file.content));

const PYTHON_MANIFEST = /^(requirements[\w.-]*\.txt|pyproject\.toml|Pipfile|setup\.py)$/;
const JVM_MANIFEST = /^(pom\.xml|build\.gradle(\.kts)?)$/;
const CSPROJ = /\.csproj$/;

const FRAMEWORKS = [
  {
    id: 'express',
    name: 'Express',
    read: readExpressRoutes,
    isUsedBy: (manifests) => named(manifests, /^package\.json$/, /"express"\s*:/),
    completeDescription: () => null
  },
  {
    id: 'aspnet',
    name: 'ASP.NET Core',
    read: readAspNetRoutes,
    isUsedBy: (manifests) => named(manifests, CSPROJ, /Microsoft\.NET\.Sdk\.Web|Microsoft\.AspNetCore/),
    completeDescription: (manifests) => {
      if (named(manifests, CSPROJ, /Swashbuckle\.AspNetCore/)) return { servedAt: '/swagger/v1/swagger.json' };
      if (named(manifests, CSPROJ, /Microsoft\.AspNetCore\.OpenApi/)) return { servedAt: '/openapi/v1.json' };
      return { addPackage: 'Swashbuckle.AspNetCore' };
    }
  },
  {
    id: 'fastapi',
    name: 'FastAPI',
    read: readFastApiRoutes,
    isUsedBy: (manifests) => named(manifests, PYTHON_MANIFEST, /\bfastapi\b/i),
    completeDescription: () => ({ servedAt: '/openapi.json' })
  },
  {
    id: 'spring',
    name: 'Spring Boot',
    read: readSpringRoutes,
    isUsedBy: (manifests) => named(manifests, JVM_MANIFEST, /spring-boot/),
    completeDescription: (manifests) =>
      named(manifests, JVM_MANIFEST, /springdoc-openapi/) ? { servedAt: '/v3/api-docs' } : { addPackage: 'org.springdoc:springdoc-openapi-starter-webmvc-ui' }
  },
  {
    id: 'flask',
    name: 'Flask',
    read: readFlaskRoutes,
    isUsedBy: (manifests) => named(manifests, PYTHON_MANIFEST, /\bflask\b/i),
    completeDescription: () => null
  }
];

module.exports = { FRAMEWORKS };
