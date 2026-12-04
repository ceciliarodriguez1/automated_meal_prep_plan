import { handle } from "@/lib/http";
import { listRatings, setRating } from "@/lib/ratings";

// GET /api/ratings  ->  { "dish key": stars, … }
export async function GET() {
  return handle(() => listRatings());
}

// PUT /api/ratings  { name: "Salmon Orzo", stars: 4 }   (stars null leaves it not rated; there is no 0)
// Returns every rating.
export async function PUT(req: Request) {
  return handle(async () => {
    const body = await req.json();
    return setRating(body.name, body.stars);
  });
}
