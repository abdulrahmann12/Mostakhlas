-- Errors of the server and of people's browsers. The values of a failed query are never written here.
CREATE TABLE error_log (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  place  text NOT NULL,
  detail text NOT NULL
);
