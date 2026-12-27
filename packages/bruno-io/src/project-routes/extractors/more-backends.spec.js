import { readNestRoutes } from './nest';
import { readNextRoutes } from './next';
import { readDjangoRoutes } from './django';
import { readGoRoutes } from './go';
import { readLaravelRoutes } from './laravel';
import { readRailsRoutes } from './rails';

const file = (path, content) => ({ path, content });
const labels = (routes) => routes.map((route) => `${route.method.toUpperCase()} ${route.path}${route.incomplete ? ' ?' : ''}`).sort();

describe('NestJS', () => {
  const common = 'import { Controller, Get, Post } from \'@nestjs/common\';\n';
  const main = file('src/main.ts', `
    import { NestFactory } from '@nestjs/core';
    const app = await NestFactory.create(AppModule);
    app.setGlobalPrefix('api', { exclude: ['health', { path: 'metrics', method: RequestMethod.GET }] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  `);

  it('puts the global prefix, the version and the controller before each method', () => {
    const routes = readNestRoutes([main, file('src/users.controller.ts', `${common}
      const BASE = 'users';
      // @Get('disabled')
      @ApiTags('users (all)')
      @Controller(BASE)
      export class UsersController {
        @Get() list() {}
        @UseGuards(AuthGuard('jwt'))
        @Get([':id', 'by-id/:id(\\\\d+)'])
        async one(@Param('id') id: string) {}
        @Version('2')
        @Post()
        create(@Body() body: CreateUser) {}
        @Get(paths.secret) hidden() {}
      }
      @Controller()
      export class HealthController {
        @Get('health') health() {}
        @Get('metrics') metrics() {}
      }
    `)]);

    expect(labels(routes)).toEqual(['GET /api/v1/users', 'GET /api/v1/users/by-id/{id}', 'GET /api/v1/users/{id}', 'GET /v1/health', 'GET /v1/metrics', 'POST /api/v2/users']);
    expect(routes.find((route) => route.method === 'post').name).toBe('create');
  });

  it('follows RouterModule and says when a prefix is only known while running', () => {
    const routes = readNestRoutes([
      file('src/main.ts', 'import { NestFactory } from \'@nestjs/core\';\nconst app = await NestFactory.create(A);\napp.setGlobalPrefix(config.get(\'prefix\'));'),
      file('src/app.module.ts', `import { RouterModule } from '@nestjs/core';
        @Module({ imports: [RouterModule.register([{ path: 'admin', module: AdminModule, children: [{ path: 'reports', module: ReportsModule }] }])] })
        export class AppModule {}
        @Module({ controllers: [ReportsController] })
        export class ReportsModule {}`),
      file('src/reports.controller.ts', `${common}@Controller({ path: 'daily' })\nexport class ReportsController { @Get(':day') one() {} }`)
    ]);

    expect(labels(routes)).toEqual(['GET /admin/reports/daily/{day} ?']);
  });

  it('gives each application of a repository its own prefix', () => {
    const app = (name, prefix) => [
      file(`apps/${name}/src/main.ts`, `import { NestFactory } from '@nestjs/core';\nconst app = await NestFactory.create(A);\napp.setGlobalPrefix('${prefix}');`),
      file(`apps/${name}/src/x.controller.ts`, `${common}@Controller('x')\nexport class X { @Get() a() {} }`)
    ];
    expect(labels(readNestRoutes([...app('shop', 'shop'), ...app('admin', 'back')]))).toEqual(['GET /back/x', 'GET /shop/x']);
  });

  it('leaves the controllers of other libraries alone', () => {
    expect(readNestRoutes([file('src/a.ts', 'import { Controller, Get } from \'routing-controllers\';\n@Controller(\'/x\')\nclass A { @Get(\'/y\') y() {} }')])).toEqual([]);
  });
});

describe('Next.js', () => {
  const manifest = file('web/package.json', '{"dependencies":{"next":"15.0.0"}}');

  it('takes the path from the folders and the methods from what each file exports', () => {
    const routes = readNextRoutes([
      manifest,
      file('web/next.config.mjs', 'export default { basePath: \'/shop\' };'),
      file('web/src/app/(public)/users/[user-id]/route.ts', 'export async function GET() {}\nexport const PATCH = withAuth(update);\nexport const dynamic = \'force-dynamic\';'),
      file('web/src/app/files/[[...path]]/route.ts', 'const handler = 1;\nexport { handler as GET, handler as POST };'),
      file('web/src/app/api/auth/[...all]/route.ts', 'export const { GET, POST } = handlers;'),
      file('web/src/app/_lib/route.ts', 'export function GET() {}'),
      file('web/src/app/users/page.tsx', 'export default function Page() {}')
    ]);

    expect(labels(routes)).toEqual([
      'GET /shop/api/auth/{wildcard}', 'GET /shop/files', 'GET /shop/files/{wildcard}', 'GET /shop/users/{user_id}',
      'PATCH /shop/users/{user_id}', 'POST /shop/api/auth/{wildcard}', 'POST /shop/files', 'POST /shop/files/{wildcard}'
    ]);
  });

  it('reads pages/api, whose handlers look at the method themselves', () => {
    const routes = readNextRoutes([
      manifest,
      file('web/pages/api/index.js', 'export default (req, res) => res.end();'),
      file('web/pages/api/users/[id].ts', 'export default function handler(req, res) {\n switch (req.method) { case \'GET\': return a(); case \'DELETE\': return b(); }\n}'),
      file('web/pages/api/pay.ts', 'async function handler(req, res) { if (req.method !== \'POST\') return res.status(405).end(); }\nexport default handler;'),
      file('web/pages/api/helpers.ts', 'export const a = 1;'),
      file('web/pages/about.js', 'export default About;')
    ]);

    expect(labels(routes)).toEqual(['DELETE /api/users/{id}', 'GET /api', 'GET /api/users/{id}', 'POST /api/pay']);
  });

  it.each([
    ['src/app/api/users/route.ts', 'GET /api/users'],
    ['src/app/api/image/route.tsx', 'GET /api/image'],
    ['src/pages/api/users.ts', 'GET /api/users'],
    ['app/app/list/route.js', 'GET /app/list']
  ])('knows the project when it is the linked folder itself: %s', (path, route) => {
    const handler = path.includes('pages/') ? 'export default () => {};' : 'export function GET() {}';
    expect(labels(readNextRoutes([file('package.json', '{"dependencies":{"next":"15.0.0"}}'), file(path, handler)]))).toEqual([route]);
  });

  it('needs the folder to be a Next.js project', () => {
    expect(readNextRoutes([file('package.json', '{}'), file('app/x/route.ts', 'export function GET() {}')])).toEqual([]);
  });
});

describe('Django', () => {
  const settings = file('shop/settings.py', 'ROOT_URLCONF = "shop.urls"\n');

  it('follows the included files and asks each view for its methods', () => {
    const routes = readDjangoRoutes([
      settings,
      file('shop/urls.py', `"""
Examples:
    path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import include, path, re_path
from users import views as user_views
from .api import router

extra = [path('status/', user_views.status)]
urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('users.urls')),
    path('api/v2/', include((router.urls, 'v2'))),
    path('x/', include(extra)),
    path('third/', include('some_package.urls')),
    # path('off/', user_views.status),
    re_path(r'^reports/(?P<year>[0-9]{4})/$', user_views.Report.as_view(), name='report'),
    re_path(r'^(a|b)*/odd$', user_views.status),
] + static(settings.MEDIA_URL)
`),
      file('users/urls.py', `from django.urls import path
from . import views
urlpatterns = [
    path('users/<int:pk>/', views.UserDetail.as_view()),
    path('login/', csrf_exempt(views.login)),
    path('files/<path:name>', views.files),
]
urlpatterns += [path('users/', views.UserViews.as_view({'get': 'list', 'post': 'create'}))]
`),
      file('users/views.py', `
class Base(generics.RetrieveUpdateDestroyAPIView):
    http_method_names = ['get', 'patch', 'delete']

class UserDetail(Base):
    pass

class Report(View):
    def get(self, request, year):
        return 1

    def post(self, request, year):
        return 2

@api_view(['POST'])
@permission_classes([AllowAny])
def login(request):
    pass

@require_http_methods(["GET", "HEAD"])
def files(request, name):
    pass

def status(request):
    pass
`),
      file('shop/api.py', `
from rest_framework import routers, viewsets
from orders.views import OrderViewSet
router = routers.DefaultRouter()
router.register(r'orders', OrderViewSet, basename='order')
`),
      file('orders/views.py', `
class OrderViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    lookup_field = "code"

    @action(detail=True, methods=['post'], url_path='pay-now')
    def pay(self, request, code=None):
        pass

    @action(detail=False)
    def recent(self, request):
        pass
`)
    ]);

    expect(labels(routes)).toEqual([
      'DELETE /api/users/{pk}/', 'GET /api/files/{wildcard}', 'GET /api/users/', 'GET /api/users/{pk}/', 'GET /api/v2/orders/', 'GET /api/v2/orders/recent/',
      'GET /api/v2/orders/{code}/', 'GET /reports/{year}/', 'GET /x/status/', 'HEAD /api/files/{wildcard}', 'PATCH /api/users/{pk}/', 'POST /api/login/', 'POST /api/users/',
      'POST /api/v2/orders/', 'POST /api/v2/orders/{code}/pay-now/', 'POST /reports/{year}/'
    ]);
    expect(routes.find((route) => route.path.endsWith('pay-now/'))).toMatchObject({ file: 'orders/views.py', name: 'pay', line: 5 });
  });

  it('follows a list of addresses taken from another file or unpacked inside another one', () => {
    const routes = readDjangoRoutes([
      file('shop/settings.py', 'ROOT_URLCONF = "shop.conf.urls"\n'),
      file('shop/conf/urls.py', 'from shop.web.urls import handler500, urlpatterns\n'),
      file('shop/web/urls.py', `from users import urls as user_urls
from . import views
more = [path('more/', views.more)]
urlpatterns: list[URLPattern] = [
    path('me/', views.me),
    *more,
    *user_urls.private_urls,
]
`),
      file('users/urls.py', 'from . import views\nprivate_urls = [path("users/", views.users)]\n')
    ]);
    expect(labels(routes)).toEqual(['GET /me/', 'GET /more/', 'GET /users/']);
  });

  it('says the start is not known when the settings are not in the folder', () => {
    const routes = readDjangoRoutes([file('users/urls.py', 'from . import views\nurlpatterns = [path("me/", views.me)]')]);
    expect(labels(routes)).toEqual(['GET /me/ ?']);
  });
});

describe('a file full of brackets that never close', () => {
  it.each(['(', '[', '{', 'path("a",'])('does not hold the app: %s', (text) => {
    const start = Date.now();
    readDjangoRoutes([file('urls.py', `from django.urls import path\nurlpatterns = [${text.repeat(30000)}`)]);
    expect(Date.now() - start).toBeLessThan(3000);
  });

  it('nor does a class with many decorators', () => {
    const start = Date.now();
    const view = `class Users(ModelViewSet):\n${'    @extend_schema(\n        a=1,\n    )\n    @action(detail=True)\n    def one(self): pass\n'.repeat(500)}x = 1\n`;
    readDjangoRoutes([file('views.py', `${view}@api_view(\n    ["POST"],\n)\ndef pay(request): pass\n`), file('urls.py', 'from .views import pay\nurlpatterns = [path("pay/", pay)]')]);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it('takes the decorators of a view, written in several lines, and not those of the class above', () => {
    const views = 'class A:\n    @api_view(["PUT"])\n    def a(self): pass\n\n@csrf_exempt\n@api_view(\n    ["POST", "DELETE"],\n)\ndef pay(request):\n    pass\n\ndef plain(request):\n    pass\n';
    const routes = readDjangoRoutes([file('views.py', views), file('urls.py', 'from . import views\nurlpatterns = [path("pay/", views.pay), path("plain/", views.plain)]')]);
    expect(routes.map(({ method, path }) => `${method} ${path}`).sort()).toEqual(['delete /pay/', 'get /plain/', 'post /pay/']);
  });

  it('still reads the addresses above the line being written', () => {
    expect(labels(readDjangoRoutes([file('urls.py', 'from . import views\nurlpatterns = [path("me/", views.me)]\nurlpatterns += [path("x/", views.x)]\nother = [path(')]))).toHaveLength(2);
  });
});

describe('Go', () => {
  it('Gin: follows groups into the functions they are handed to', () => {
    const routes = readGoRoutes([
      file('main.go', `package main
import ("github.com/gin-gonic/gin"; "shop/users")
const apiPath = "/api"
func main() {
	r := gin.Default()
	r.GET("/ping", func(c *gin.Context) { c.Get("userID"); http.Get("/no") })
	v1 := r.Group(apiPath + "/v1")
	users.Register(v1.Group("/users"))
	users.Register(r.Group("/people"))
	r.NoRoute(func(c *gin.Context) {})
	// r.GET("/off", off)
	r.Handle("PUT", "/x/*rest", h)
}`),
      file('users/routes.go', `package users
import "github.com/gin-gonic/gin"
func Register(rg *gin.RouterGroup) {
	rg.GET("", list)
	rg.POST("/:id/avatar", auth(), saveAvatar)
}`)
    ]);
    expect(labels(routes)).toEqual(['GET /api/v1/users', 'GET /people', 'GET /ping', 'POST /api/v1/users/{id}/avatar', 'POST /people/{id}/avatar', 'PUT /x/{wildcard}']);
    expect(routes.find((route) => route.method === 'post').name).toBe('saveAvatar');
  });

  it('Chi: nested routers and mounted ones', () => {
    const routes = readGoRoutes([file('main.go', `package main
import "github.com/go-chi/chi/v5"
func main() {
	r := chi.NewRouter()
	r.Route("/articles", func(r chi.Router) {
		r.With(paginate).Get("/", list)
		r.Route("/{id:[0-9]+}", func(r chi.Router) {
			r.Get("/", get)
			r.Delete("/", remove)
		})
	})
	r.Group(func(r chi.Router) { r.Post("/login", login) })
	r.Mount("/admin", adminRouter())
	r.Get("/last", last)
}
func adminRouter() http.Handler {
	r := chi.NewRouter()
	r.Get("/users", users)
	return r
}`)]);
    expect(labels(routes)).toEqual(['DELETE /articles/{id}', 'GET /admin/users', 'GET /articles', 'GET /articles/{id}', 'GET /last', 'POST /login']);
  });

  it('Echo, Fiber, Gorilla Mux and net/http', () => {
    const inMain = (imports, body) => labels(readGoRoutes([file('main.go', `package main\nimport "${imports}"\nfunc main() {\n${body}\n}`)]));

    expect(inMain('github.com/labstack/echo/v4', 'e := echo.New()\ng := e.Group("/api")\ng.DELETE("/a/:id", x)\ne.Match([]string{"GET", "POST"}, "/m", x)')).toEqual(['DELETE /api/a/{id}', 'GET /m', 'POST /m']);
    expect(inMain('github.com/gofiber/fiber/v2', 'app := fiber.New()\napi := app.Group("/api", logger.New())\napi.Get("/u/:id<int>?", x)\nsub := fiber.New()\nsub.Post("/s", x)\napp.Mount("/sub", sub)')).toEqual(['GET /api/u/{id}', 'POST /sub/s']);
    expect(inMain('github.com/gorilla/mux', 'r := mux.NewRouter().StrictSlash(true)\ns := r.PathPrefix("/api").Subrouter()\ns.HandleFunc("/u/{id:[0-9]{2}}", x).Methods("GET", http.MethodPut).Name("u")')).toEqual(['GET /api/u/{id}', 'PUT /api/u/{id}']);
    expect(inMain('net/http', 'mux := http.NewServeMux()\nmux.HandleFunc("POST /items/{id}", x)\nmux.HandleFunc("GET /f/{rest...}", x)\nmux.Handle("GET /{$}", x)\nroot := http.NewServeMux()\nroot.Handle("/v1/", http.StripPrefix("/v1", mux))\nhttp.HandleFunc("/old", x)')).toEqual(['GET /old', 'GET /v1', 'GET /v1/f/{wildcard}', 'POST /v1/items/{id}']);
  });

  it('follows a router kept in a struct, and marks one that nobody was seen making', () => {
    const routes = readGoRoutes([file('server.go', `package api
import "github.com/gin-gonic/gin"
type Server struct {
	router *gin.Engine
}
func New() *Server {
	s := &Server{router: gin.Default()}
	s.routes()
	return s
}
func (s *Server) routes() {
	s.router.GET("/a", a)
}
func Extra(g *gin.RouterGroup) {
	g.GET("/b", b)
}`)]);
    expect(labels(routes)).toEqual(['GET /a', 'GET /b ?']);
  });
});

describe('Laravel', () => {
  it('reads groups, resources and the prefix of the API file', () => {
    const routes = readLaravelRoutes([
      file('routes/api.php', `<?php
Route::get('/health', fn () => 'ok');
# Route::get('/off', 'X@y');
Route::middleware(['auth:sanctum'])->prefix('v1')->group(function () {
    Route::apiResource('blog-posts.comments', CommentController::class)->only(['index', 'update']);
    Route::controller(UserController::class)->group(function () {
        Route::get('/users/{user:slug}/{tab?}', 'show')->name('users.show');
        Route::match(['put', 'patch'], 'users/{user}', 'update');
    });
    Route::group(['prefix' => 'admin'], function () { Route::post('jobs', [JobController::class, 'store']); });
});
Route::prefix(config('x'))->group(function () { Route::delete('odd', 'X@y'); });
require __DIR__.'/extra.php';`),
      file('routes/extra.php', '<?php Route::get(\'extra\', \'X@y\');'),
      file('routes/web.php', '<?php Route::resource(\'categories\', C::class)->except([\'destroy\', \'show\', \'update\']);'),
      file('routes/console.php', '<?php Artisan::command(\'inspire\', fn () => 1);')
    ]);

    expect(labels(routes)).toEqual([
      'DELETE /api/odd ?', 'GET /api/extra', 'GET /api/health', 'GET /api/v1/blog-posts/{blog_post}/comments', 'GET /api/v1/users/{user}/{tab}',
      'GET /categories', 'GET /categories/create', 'GET /categories/{category}/edit', 'PATCH /api/v1/blog-posts/{blog_post}/comments/{comment}', 'PATCH /api/v1/users/{user}',
      'POST /api/v1/admin/jobs', 'POST /categories', 'PUT /api/v1/blog-posts/{blog_post}/comments/{comment}', 'PUT /api/v1/users/{user}'
    ]);
    expect(routes.filter((route) => route.method === 'put').every((route) => route.sameAs === 'patch')).toBe(true);
  });

  it('uses the prefix the application gives each file', () => {
    const routes = readLaravelRoutes([
      file('bootstrap/app.php', '<?php return Application::configure()->withRouting(api: __DIR__.\'/../routes/api.php\', apiPrefix: \'rest\', then: function () { Route::prefix(\'partners\')->group(base_path(\'routes/partners.php\')); });'),
      file('routes/api.php', '<?php Route::get(\'a\', \'X@y\');'),
      file('routes/partners.php', '<?php Route::get(\'b\', \'X@y\');'),
      file('routes/lost.php', '<?php Route::get(\'c\', \'X@y\');')
    ]);
    expect(labels(routes)).toEqual(['GET /c ?', 'GET /partners/b', 'GET /rest/a']);
  });
});

describe('Ruby on Rails', () => {
  it('reads resources, namespaces, scopes and concerns', () => {
    const routes = readRailsRoutes([
      file('config/application.rb', 'module Shop\n  config.api_only = true\nend'),
      file('config/routes.rb', `Rails.application.routes.draw do
  root 'home#index'
  # get '/off', to: 'x#y'
  concern :likeable do
    resource :like, only: [:create]
  end
  namespace :api do
    scope module: :v1, path: 'v1' do
      resources :categories, only: %i[index show],
                             param: :slug do
        member do
          post :publish
        end
        get :top, on: :collection
        resources :products, only: :update, concerns: :likeable
      end
    end
    if Rails.env.development?
      get 'debug', to: 'debug#show'
    end
  end
  resource :profile, only: [:show]
  match '/search(.:format)', to: 'search#index', via: [:get, :post]
  get 'files/*path' => 'files#show'
  draw :admin
  mount Sidekiq::Web => '/sidekiq'
end`),
      file('config/routes/admin.rb', 'scope \'/admin\' do\n  delete \'cache/:id\', to: \'cache#destroy\'\nend')
    ]);

    expect(labels(routes)).toEqual([
      'DELETE /admin/cache/{id}', 'GET /', 'GET /api/debug', 'GET /api/v1/categories', 'GET /api/v1/categories/top', 'GET /api/v1/categories/{slug}', 'GET /files/{wildcard}', 'GET /profile', 'GET /search',
      'PATCH /api/v1/categories/{category_slug}/products/{id}', 'POST /api/v1/categories/{category_slug}/products/{product_id}/like', 'POST /api/v1/categories/{slug}/publish', 'POST /search',
      'PUT /api/v1/categories/{category_slug}/products/{id}'
    ]);
    expect(routes.find((route) => route.path.startsWith('/admin'))).toMatchObject({ file: 'config/routes/admin.rb', line: 2 });
  });

  it('adds the pages of a whole application and what Devise declares', () => {
    const routes = readRailsRoutes([
      file('app/models/user.rb', 'class User\n  devise :database_authenticatable,\n         :recoverable\nend'),
      file('config/routes.rb', 'Rails.application.routes.draw do\n  resources :news, only: [:new, :edit]\n  devise_for :users, path_names: { sign_in: :login }\nend')
    ]);
    expect(labels(routes)).toEqual([
      'DELETE /users/sign_out', 'GET /news/new', 'GET /news/{id}/edit', 'GET /users/login', 'GET /users/password/edit', 'GET /users/password/new',
      'PATCH /users/password', 'POST /users/login', 'POST /users/password', 'PUT /users/password'
    ]);
  });
});
