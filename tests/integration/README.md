Tests that need a real MongoDB replica set. Run them with `npm run test:db`.

They use the server in `.env`, but each file creates its own `reelwise_test_*` database and deletes it at the end.
