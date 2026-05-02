# vroom-gateway

API gateway for the VROOM VROOM assignment UI.

## Routes

- `GET /health`
- `GET /api/riders`
- `POST /api/riders`
- `GET /api/drivers`
- `POST /api/drivers`
- `POST /api/trips`
- `GET /api/trips/:id`
- `POST /api/trips/:id/accept`
- `POST /api/trips/:id/start`
- `POST /api/trips/:id/complete`
- `POST /api/trips/:id/rating`
- `GET /api/trips/:id/ratings`
- `GET /api/ratings/:targetType/:targetId/summary`

## Local Run

```bash
npm start
```

Environment variables:

- `RIDER_SERVICE_URL`, default `http://localhost:8081`
- `DRIVER_SERVICE_URL`, default `http://localhost:3003`
- `TRIP_SERVICE_URL`, default `http://localhost:3002`
- `PAYMENT_SERVICE_URL`, default `http://localhost:8082`
- `RATING_SERVICE_URL`, default `http://localhost:8085`
