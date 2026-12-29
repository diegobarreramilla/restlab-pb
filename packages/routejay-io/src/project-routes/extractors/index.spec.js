import { readExpressRoutes } from './express';
import { readFastApiRoutes, readFlaskRoutes } from './python';
import { readSpringRoutes } from './spring';
import { readAspNetRoutes } from './aspnet';

const file = (path, content) => ({ path, content });
const labels = (routes) => routes.map((route) => `${route.method.toUpperCase()} ${route.path}`).sort();

describe('Express', () => {
  const project = [
    file('src/app.js', `
      const express = require('express');
      const usersRouter = require('./routes/users');
      const { ordersRouter } = require('./routes/orders');
      const app = express();
      const admin = express.Router();
      app.set('port', 3000);
      app.get('port');
      app.get('/health', (req, res) => res.send('ok'));
      // app.get('/disabled', handler);
      admin.delete('/cache', clear);
      app.use('/admin', auth, admin);
      app.use('/api/users', usersRouter);
      app.use('/api', require('./routes/files'));
      app.use(ordersRouter);
      axios.get('/not-a-route', {});
      app.listen(3000);
    `),
    file('src/routes/users.js', `
      const router = require('express').Router();
      router.get('/', list);
      router.get('/:id', one);
      router.route('/:id/avatar')
        .put(upload, save)
        .delete(remove);
      module.exports = router;
    `),
    file('src/routes/files.js', `
      const { Router } = require('express');
      const router = Router();
      router.post('/files/:name(\\\\w+)', save);
      module.exports = router;
    `),
    file('src/routes/orders.ts', `
      import { Router } from 'express';
      export const ordersRouter = Router();
      ordersRouter.get(\`/orders\`, list);
    `),
    file('src/routes/orphan.js', `
      const express = require('express');
      const router = express.Router();
      router.get('/lost', handler);
    `)
  ];
  const routes = readExpressRoutes(project);

  it('reads the routes with the prefixes of every place their router is mounted', () => {
    expect(labels(routes)).toEqual([
      'DELETE /admin/cache',
      'DELETE /api/users/{id}/avatar',
      'GET /api/users',
      'GET /api/users/{id}',
      'GET /health',
      'GET /lost',
      'GET /orders',
      'POST /api/files/{name}',
      'PUT /api/users/{id}/avatar'
    ]);
  });

  it('says where each route is written', () => {
    expect(routes.find((route) => route.path === '/health')).toMatchObject({ file: 'src/app.js', line: 9 });
  });

  it('marks a router nobody mounts, since its prefix is unknown', () => {
    expect(routes.find((route) => route.path === '/lost').incomplete).toBe(true);
    expect(routes.find((route) => route.path === '/api/users').incomplete).toBeUndefined();
  });

  it('follows routers mounted with .use() chained onto Router(), including an exported unnamed one', () => {
    const chained = readExpressRoutes([
      file('src/main.ts', `
        import express from 'express';
        import routes from './routes/routes';
        const app = express();
        app.use(routes);
      `),
      file('src/routes/routes.ts', `
        import { Router } from 'express';
        import tags from './tags';
        import users from './users';
        const api = Router()
          .use(tags)
          .use('/accounts', users);
        export default Router().use('/api', api);
      `),
      file('src/routes/tags.ts', `
        import { Router } from 'express';
        const router = Router();
        router.get('/tags', list);
        export default router;
      `),
      file('src/routes/users.ts', `
        import { Router } from 'express';
        const router = Router();
        router.post('/login', login);
        export default router;
      `)
    ]);
    expect(labels(chained)).toEqual(['GET /api/tags', 'POST /api/accounts/login']);
    expect(chained.some((route) => route.incomplete)).toBe(false);
  });

  it('reads nothing from code that only looks like it', () => {
    expect(readExpressRoutes([file('client.js', `const api = axios.create(); api.get('/users', {}); router.push('/home');`)])).toEqual([]);
  });
});

describe('FastAPI', () => {
  const project = [
    file('app/main.py', `
from fastapi import FastAPI
from app.routers import users
from .routers.items import router as items_router

app = FastAPI(title="Shop")
app.include_router(users.router, prefix="/api")
app.include_router(items_router)

@app.get("/health")
async def health():
    return {"ok": True}

# @app.get("/disabled")
`),
    file('app/routers/users.py', `
from fastapi import APIRouter
router = APIRouter(prefix="/users", tags=["users"])

@router.get("/")
def list_users(): ...

@router.post(
    "/{user_id}/roles",
    status_code=201,
)
def add_role(user_id: int): ...

@router.api_route("/{user_id}", methods=["GET", "DELETE"])
def one(user_id: int): ...
`),
    file('app/routers/items.py', `
from fastapi import APIRouter
router = APIRouter()

@router.get("/files/{file_path:path}")
def read_file(file_path: str): ...
`)
  ];
  const routes = readFastApiRoutes(project);

  it('reads the decorators with the prefix of the router and of where it is included', () => {
    expect(labels(routes)).toEqual([
      'DELETE /api/users/{user_id}',
      'GET /api/users',
      'GET /api/users/{user_id}',
      'GET /files/{file_path}',
      'GET /health',
      'POST /api/users/{user_id}/roles'
    ]);
  });

  it('names each route after its function', () => {
    expect(routes.find((route) => route.method === 'post')).toMatchObject({ name: 'add_role', file: 'app/routers/users.py' });
  });

  it('marks the routes under a prefix read from a setting, since its value is unknown', () => {
    const routes = readFastApiRoutes([
      file('app/main.py', `
from fastapi import FastAPI
from app.api.routes.api import router as api_router

application = FastAPI()
application.include_router(api_router, prefix=settings.api_prefix)
`),
      file('app/api/routes/api.py', `
from fastapi import APIRouter
from app.api.routes import tags
router = APIRouter()
router.include_router(tags.router, prefix="/tags")
`),
      file('app/api/routes/tags.py', `
from fastapi import APIRouter
router = APIRouter()

@router.get("")
def list_tags(): ...
`)
    ]);
    expect(routes).toEqual([expect.objectContaining({ method: 'get', path: '/tags', incomplete: true })]);
  });

  it('leaves a Flask project alone', () => {
    expect(readFastApiRoutes([file('app.py', `app = Flask(__name__)\n@app.route("/x")\ndef x(): ...`)])).toEqual([]);
  });
});

describe('Flask', () => {
  const project = [
    file('shop/__init__.py', `
from flask import Flask
from .users import bp as users_bp
from . import orders

def create_app():
    app = Flask(__name__)
    app.register_blueprint(users_bp)
    app.register_blueprint(orders.bp, url_prefix='/orders')
    return app
`),
    file('shop/users.py', `
from flask import Blueprint
bp = Blueprint('users', __name__, url_prefix='/users')

@bp.route('/')
def index(): ...

@bp.route('/<int:user_id>', methods=['GET', 'PUT'])
def user(user_id): ...
`),
    file('shop/orders.py', `
from flask import Blueprint
bp = Blueprint('orders', __name__)

@bp.post('/<uuid:order_id>/pay')
def pay(order_id): ...
`),
    file('app.py', `
from flask import Flask
app = Flask(__name__)

@app.route("/ping")
def ping(): ...
`)
  ];

  it('reads the routes of the app and of its blueprints, wherever the prefix is given', () => {
    expect(labels(readFlaskRoutes(project))).toEqual([
      'GET /ping',
      'GET /users',
      'GET /users/{user_id}',
      'POST /orders/{order_id}/pay',
      'PUT /users/{user_id}'
    ]);
  });

  it('tells apart blueprints in modules that share a name, registered by their dotted path', () => {
    const views = (name, path) => file(`conduit/${name}/views.py`, `
from flask import Blueprint
blueprint = Blueprint('${name}', __name__)

@blueprint.route('${path}', methods=('GET',))
def show(): ...
`);
    const routes = readFlaskRoutes([
      file('conduit/app.py', `
from flask import Flask
from conduit import user, articles

def create_app():
    app = Flask(__name__)
    app.register_blueprint(user.views.blueprint)
    app.register_blueprint(articles.views.blueprint, url_prefix='/api')
    return app
`),
      views('user', '/user'),
      views('articles', '/articles')
    ]);
    expect(labels(routes)).toEqual(['GET /api/articles', 'GET /user']);
    expect(routes.some((route) => route.incomplete)).toBe(false);
  });
});

describe('Spring', () => {
  const project = [
    file('src/main/resources/application.properties', 'server.port=8080\nserver.servlet.context-path=/shop\n'),
    file('src/main/java/shop/UserController.java', `
package shop;

@RestController
@RequestMapping("/api/users")
public class UserController {

    @GetMapping
    public List<User> list() { return service.all(); }

    @GetMapping("/{id:[0-9]+}")
    public User one(@PathVariable Long id) { return service.one(id); }

    @PostMapping(value = "/{id}/roles", consumes = "application/json")
    public void addRole(@PathVariable Long id, @RequestBody Role role) {}

    // @DeleteMapping("/disabled")
    @RequestMapping(path = {"/search", "/find"}, method = {RequestMethod.GET, RequestMethod.POST})
    public List<User> search() { return null; }
}
`),
    file('src/main/kotlin/shop/OrderController.kt', `
@RestController
class OrderController {
    @DeleteMapping("/orders/{id}")
    fun cancel(@PathVariable id: Long) {}
}
`),
    file('src/main/java/shop/UserService.java', 'public class UserService { @GetMapping("/not-a-controller") void x() {} }')
  ];
  const routes = readSpringRoutes(project);

  it('reads the mappings under the class mapping and the context path', () => {
    expect(labels(routes)).toEqual([
      'DELETE /shop/orders/{id}',
      'GET /shop/api/users',
      'GET /shop/api/users/find',
      'GET /shop/api/users/search',
      'GET /shop/api/users/{id}',
      'POST /shop/api/users/find',
      'POST /shop/api/users/search',
      'POST /shop/api/users/{id}/roles'
    ]);
  });

  it('names each route after its method', () => {
    expect(routes.find((route) => route.path === '/shop/api/users/{id}/roles').name).toBe('addRole');
    expect(routes.find((route) => route.method === 'delete').name).toBe('cancel');
  });

  it('reads the method of a request mapping written with a static import', () => {
    const imported = readSpringRoutes([file('UsersApi.java', `
import static org.springframework.web.bind.annotation.RequestMethod.POST;

@RestController
public class UsersApi {
  @RequestMapping(path = "/users/login", method = POST)
  public ResponseEntity login() { return null; }

  @RequestMapping(value = "/users", method = {GET, PUT})
  public ResponseEntity users() { return null; }
}
`)]);
    expect(labels(imported)).toEqual(['GET /users', 'POST /users/login', 'PUT /users']);
  });
});

describe('ASP.NET Core', () => {
  const project = [
    file('Controllers/UsersController.cs', `
namespace Shop.Controllers;

[ApiController]
[Route("api/[controller]")]
public class UsersController : ControllerBase
{
    [HttpGet]
    public IEnumerable<User> List() => _users.All();

    [HttpGet("{id:int}")]
    public ActionResult<User> One(int id) => _users.One(id);

    [HttpPost]
    [Route("{id}/roles")]
    public async Task<IActionResult> AddRole(int id, Role role) { return Ok(); }

    [HttpDelete("/api/cache")]
    public IActionResult Clear() => Ok();

    [HttpPut("[action]/{id?}")]
    public IActionResult Rename(int? id) => Ok();
}
`),
    file('Program.cs', `
var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
var api = app.MapGroup("/api");
var orders = api.MapGroup("/orders");
app.MapGet("/health", () => "ok");
orders.MapPost("/{id:guid}/pay", (Guid id) => Results.Ok());
// app.MapGet("/disabled", () => "no");
app.Run();
`)
  ];
  const routes = readAspNetRoutes(project);

  it('reads controllers and minimal APIs, with their tokens, constraints and groups', () => {
    expect(labels(routes)).toEqual([
      'DELETE /api/cache',
      'GET /api/Users',
      'GET /api/Users/{id}',
      'GET /health',
      'POST /api/Users/{id}/roles',
      'POST /api/orders/{id}/pay',
      'PUT /api/Users/Rename/{id}'
    ]);
  });

  it('names each controller route after its action', () => {
    expect(routes.find((route) => route.path === '/api/Users/{id}/roles').name).toBe('AddRole');
  });

  it('reads the endpoint classes of the CleanArchitecture template, with the prefix of each one', () => {
    const endpoints = readAspNetRoutes([
      file('Web/Endpoints/TodoItems.cs', `
public class TodoItems : IEndpointGroup
{
    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization();
        groupBuilder.MapPost(CreateTodoItem);
        groupBuilder.MapPut(UpdateTodoItem, "{id:int}").RequireAuthorization();
        groupBuilder.MapGet("export", () => Results.Ok());
    }
}
`),
      file('Web/Endpoints/Notes.cs', `
public class Notes : IEndpointGroup
{
    public static string? RoutePrefix => "/api/lists/{listId}/notes";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.MapGet(GetNotes);
    }
}
`)
    ]);
    expect(labels(endpoints)).toEqual([
      'GET /api/TodoItems/export',
      'GET /api/lists/{listId}/notes',
      'POST /api/TodoItems',
      'PUT /api/TodoItems/{id}'
    ]);
    expect(endpoints.find((route) => route.method === 'put')).toMatchObject({ name: 'UpdateTodoItem', line: 8 });
  });

  it('reads the endpoint classes of earlier versions of the template, whose calls are chained', () => {
    const endpoints = readAspNetRoutes([
      file('Web/Infrastructure/WebApplicationExtensions.cs', `
public static RouteGroupBuilder MapGroup(this WebApplication app, EndpointGroupBase group)
{
    var groupName = group.GroupName ?? group.GetType().Name;
    return app.MapGroup($"/v1/{groupName}").WithTags(groupName);
}
`),
      file('Web/Endpoints/TodoLists.cs', `
public class TodoLists : EndpointGroupBase
{
    public override string? GroupName => "lists";

    public override void Map(WebApplication app)
    {
        app.MapGroup(this)
            .RequireAuthorization()
            .MapGet(GetTodoLists)
            .MapDelete(DeleteTodoList, "{id}");
    }
}
`)
    ]);
    expect(labels(endpoints)).toEqual(['DELETE /v1/lists/{id}', 'GET /v1/lists']);
  });

  it('does not take a method given to another class for a route', () => {
    expect(readAspNetRoutes([file('Client.cs', 'class Client { void Run() { cache.MapGet(handler); } }')])).toEqual([]);
  });
});
