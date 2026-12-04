# Wait-Time Frontend

React + Vite (plain JavaScript). Needs the backend running on port 8000; the Vite proxy
sends `/api/...` to it.

```cmd
npm install
npm run dev
```

## Moving to another machine

Run `tools/make_setup.py`, copy the setup file's content, paste it into a new file with the
same name on the other machine, and run it.

```cmd
python tools/make_setup.py frontend frontend_waittime -o setup_frontend.cjs
node setup_frontend.cjs            (on the other machine; add --update to refresh an existing folder)
```
