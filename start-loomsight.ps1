# LoomSight – One-Command Local Startup Script
Write-Host "Starting LoomSight – Textile Intelligence Platform..." -ForegroundColor Cyan

# Start FastAPI backend on port 8000
Start-Process powershell -ArgumentList "-NoExit", "-Command", "uvicorn app.main:app --app-dir backend --reload --port 8000"

# Start React Vite frontend on port 5173
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location frontend; npm.cmd run dev"

Write-Host "Backend API Docs : http://localhost:8000/docs" -ForegroundColor Green
Write-Host "LoomSight Web UI : http://localhost:5173" -ForegroundColor Green
