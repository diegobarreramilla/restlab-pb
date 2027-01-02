const fs = require('fs');
const { default: chalk } = require('chalk');
const { readProjectRoutes, readDescriptionFile } = require('@routejay/io');
const { EXIT_STATUS } = require('../constants');

const PLACE_NAMES = { query: 'query parameter', header: 'header', body: 'body field' };

const routeText = (route) => `${route.method} ${route.path}${route.location ? chalk.dim(` (${route.location})`) : ''}`;

const describeChange = ({ change, in: place, name, expected, actual }) => {
  if (change === 'body-type') return `the body is sent as ${actual}, the route takes ${expected}`;
  if (change === 'type') return `${name ? `body field "${name}"` : 'the body'} is ${actual}, should be ${expected}`;
  if (!name) return 'a body is required and none is sent';
  return change === 'missing' ? `required ${PLACE_NAMES[place]} "${name}" is missing` : `${PLACE_NAMES[place]} "${name}" is not in the description`;
};

/** The routes of a project folder, or of an OpenAPI file: `{ project }`, or why there are none and how to exit. */
const readRoutes = async (target) => {
  let stats;
  try {
    stats = fs.statSync(target);
  } catch (error) {
    return { error: `Not found: ${target}`, exitCode: EXIT_STATUS.ERROR_FILE_NOT_FOUND };
  }
  const project = stats.isDirectory() ? await readProjectRoutes(target) : await readDescriptionFile(target);
  if (project.spec) return { project };
  return {
    error: stats.isDirectory()
      ? `No routes found in ${target}. Routejay reads OpenAPI files, Express, NestJS, Next.js, FastAPI, Flask, Django, Spring Boot, ASP.NET Core, Go, Laravel and Ruby on Rails.`
      : `Not an OpenAPI or Swagger description: ${target}`,
    exitCode: EXIT_STATUS.ERROR_INVALID_FILE
  };
};

module.exports = { routeText, describeChange, readRoutes };
