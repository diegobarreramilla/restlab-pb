# Routejay CLI

The Routejay CLI runs your collections from a terminal or a CI pipeline with the same engine as the app. Use it to test your APIs against different environments and to run the same checks on every push.

The command is `routejay`. `bru` is kept as an alias, so scripts and pipelines written for it keep working.

Full guide: [Routejay documentation](https://github.com/diegobarreramilla/routejay-pb/tree/main/docs/guide).

## Installation

The CLI is not published to npm yet. Run it from a clone of the repository:

```bash
npm install --legacy-peer-deps
npm link --workspace=packages/routejay-cli   # puts `routejay` and `bru` on your PATH
```

## Getting started

Navigate to the directory where your API collection resides, and then run:

```bash
routejay run
```

This command will run all the requests in your collection. You can also run a single request by specifying its filename:

```bash
routejay run request.bru
```

Or run all requests in a collection's subfolder:

```bash
routejay run folder
```

If you need to use an environment, you can specify it with the `--env` option:

```bash
routejay run folder --env Local
```

If you need to collect the results of your API tests, you can specify the `--output` option:

```bash
routejay run folder --output results.json
```

If you need to run a set of requests that connect to peers with both publicly and privately signed certificates respectively, you can add private CA certificates via the `--cacert` option. By default, these certificates will be used in addition to the default truststore:

```bash
routejay run folder --cacert myCustomCA.pem
```

If you need to limit the trusted CA to a specified set when validating the request peer, provide them via `--cacert` and in addition use `--ignore-truststore` to disable the default truststore:

```bash
routejay run request.bru --cacert myCustomCA.pem --ignore-truststore
```

## Checking a Collection

`routejay check` looks for undefined variables, variables missing from some environments, requests without a URL and repeated names. It sends nothing:

```bash
routejay check
```

Add `--drift` to compare the saved requests with your project, given as its folder (Express, NestJS, Next.js, FastAPI, Flask, Django, Spring Boot, ASP.NET Core, Go, Laravel, Ruby on Rails or an OpenAPI file in it) or as an OpenAPI file:

```bash
routejay check --drift ../shop-api
routejay check --drift openapi.yml --format json
```

From source code it knows methods and paths. From an OpenAPI description it also compares query parameters, headers and body fields: what is missing, unknown or of another type.

| Option         | Details                                                                        |
| -------------- | ------------------------------------------------------------------------------ |
| `--drift`      | Project folder or OpenAPI file to compare with                                 |
| `--known-vars` | Variables defined outside the collection, such as global ones, comma-separated |
| `--format`     | `text` (default) or `json`                                                     |

The exit code is 0 when there is nothing to review and 14 when there is, so a CI job fails on drift.

## Creating Requests from a Project

`routejay routes` reads the same projects as `check --drift` and shows the routes no request calls, and what each request lacks of what its route requires. By itself it writes nothing:

```bash
routejay routes ../shop-api
```

`--create` creates a request for each of those routes, in a folder per group, with the parameters, headers and body the description gives. It never writes over a file. `--complete` adds to one request the required parameters, headers and body fields it lacks, and keeps everything else:

```bash
routejay routes ../shop-api --create --server "{{baseUrl}}"
routejay routes openapi.yml --complete orders/create.bru
```

| Option       | Details                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------- |
| `--create`   | Create a request for each route that no request calls                                    |
| `--server`   | What the new requests put before the path. By default, what the other requests use       |
| `--complete` | The file of one request, to add what its route requires. Needs an OpenAPI description    |
| `--format`   | `text` (default) or `json`                                                               |

Nothing is sent. Routes whose full path could not be found in the code are listed and not created.

## Generating Documentation

Write the documentation of the collection in the current folder as one HTML file that opens with no connection:

```bash
routejay docs generate -o docs/api.html --envs Production
```

Document one folder, or write Markdown for a repository or an AI agent:

```bash
routejay docs generate --folder Users/Admin
routejay docs generate --format markdown -o API.md
```

`--no-try-it` writes a page that cannot send requests. Credentials written by hand become variables, and anything tagged `no-docs` is left out. Run `routejay docs generate --help` for every option.

## Importing Collections

You can import collections from other formats, such as OpenAPI, using the import command:

```bash
routejay import openapi --source api.yml --output ~/Desktop/my-collections --collection-name "My API"
```

You can also use the shorter form with aliases:

```bash
routejay import openapi -s api.yml -o ~/Desktop/my-collections -n "My API"
```

This creates the collection directory `~/Desktop/my-collections/My API`, which can be opened in Routejay.

You can also import directly from a URL:

```bash
routejay import openapi --source https://example.com/api-spec.json --output ~/Desktop --collection-name "Remote API"
```

You can also export the collection as a JSON file:

```bash
routejay import openapi --source api.yml --output-file ~/Desktop/my-collection.json --collection-name "My API"
```

Import from Insomnia, either its YAML (version 5) or its JSON (version 4) export:

```bash
routejay import insomnia --source insomnia.yaml --output ~/Desktop/my-collections
```

Import a browser recording (HAR). Cookies, tokens and passwords are left out, and listed so you can fill them in:

```bash
routejay import har --source recording.har --output ~/Desktop/my-collections
```

Import Options:

| Option                    | Details                                            |
| ------------------------- | -------------------------------------------------- |
| --source, -s              | Path to the source file or URL (required)          |
| --output, -o              | Directory to create the collection in              |
| --output-file, -f         | Path to the output JSON file                       |
| --collection-name, -n     | Name for the imported collection                   |
| --insecure                | Skip SSL certificate validation when fetching from URLs |
| --auth-placement          | Where to set the spec's auth: request (default) on each request, collection on the collection for requests to inherit |
| --request-name-source     | Field used to name requests: summary (default), operationId, description or path. Missing fields fall back in that order |

## Command Line Options

| Option                       | Details                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------- |
| -h, --help                   | Show help                                                                     |
| --version                    | Show version number                                                           |
| -r                           | Indicates a recursive run (default: false)                                    |
| --cacert [string]            | CA certificate to verify peer against                                         |
| --env [string]               | Specify environment to run with                                               |
| --env-var [string]           | Overwrite a single environment variable, multiple usages possible             |
| -o, --output [string]        | Path to write file results to                                                 |
| -f, --format [string]        | Format of the file results; available formats are "json" (default) or "junit" |
| --reporter-json [string]     | Path to generate a JSON report                                                |
| --reporter-junit [string]    | Path to generate a JUnit report                                               |
| --reporter-html [string]     | Path to generate an HTML report                                               |
| --insecure                   | Allow insecure server connections                                             |
| --tests-only                 | Only run requests that have tests                                             |
| --sort-by-values             | Send first the requests whose answers give the variables that others use      |
| --bail                       | Stop execution after a failure of a request, test, or assertion               |
| --csv-file-path              | CSV file to run the collection with                                           |
| --reporter--skip-all-headers | Skip all headers in the report                                                |
| --reporter-skip-headers      | Skip specific headers in the report                                           |
| --client-cert-config         | Client certificate configuration by passing a JSON file                       |
| --delay [number]             | Add delay to each request                                                     |
| --csv-file-path [string]     | Repeat the run for each row of a CSV file, with its columns as variables      |
| --json-file-path [string]    | The same with a JSON file that holds a list of objects                        |
| --iteration-count [number]   | Repeat the run this many times, or use only the first rows of the data file   |

## Scripting

The CLI returns the following exit status codes:

- `0` -- execution successful
- `1` -- an assertion, test, or request in the executed collection failed
- `2` -- the specified output directory does not exist
- `3` -- the request chain seems to loop endlessly
- `4` -- the CLI was called outside of a collection root directory
- `5` -- the specified input file does not exist
- `6` -- the specified environment does not exist
- `7` -- the environment override was not a string or object
- `8` -- an environment override is malformed
- `9` -- an invalid output format was requested
- `255` -- another error occurred

## Demo

![demo](assets/images/cli-demo.png)

## Support

Report problems and ideas in the [Routejay repository](https://github.com/diegobarreramilla/routejay-pb/issues).

## License

[MIT](license.md)
