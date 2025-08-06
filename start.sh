#!/bin/bash

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Starting Visualizer Molstar Application${NC}"
echo -e "${BLUE}=======================================${NC}"

# Function to cleanup on exit
cleanup() {
    echo -e "\n${YELLOW}🛑 Stopping all processes...${NC}"
    pkill -f "flask run"
    pkill -f "npm start"
    pkill -f "react-scripts start"
    echo -e "${GREEN}✅ All processes stopped${NC}"
    exit 0
}

# Set up signal handlers
trap cleanup SIGINT SIGTERM

# Check if api directory exists
if [ ! -d "api" ]; then
    echo -e "${RED}❌ API directory not found${NC}"
    exit 1
fi

# Check if frontend directory exists
if [ ! -d "frontend" ]; then
    echo -e "${RED}❌ Frontend directory not found${NC}"
    exit 1
fi

# Start backend in background
echo -e "${BLUE}🔧 Starting backend server...${NC}"
cd api
if [ ! -f "gateway.py" ]; then
    echo -e "${RED}❌ Backend gateway.py not found${NC}"
    exit 1
fi

# Start Flask backend
python gateway.py > ../backend.log 2>&1 &
BACKEND_PID=$!
echo -e "${GREEN}✅ Backend started (PID: $BACKEND_PID)${NC}"

# Wait a moment for backend to start
sleep 3

# Check if backend is running
if ! kill -0 $BACKEND_PID 2>/dev/null; then
    echo -e "${RED}❌ Backend failed to start. Check backend.log for details${NC}"
    cat ../backend.log
    exit 1
fi

# Start frontend
echo -e "${BLUE}🔧 Starting frontend server...${NC}"
cd ../frontend

# Check if package.json exists
if [ ! -f "package.json" ]; then
    echo -e "${RED}❌ Frontend package.json not found${NC}"
    kill $BACKEND_PID
    exit 1
fi

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}📦 Installing frontend dependencies...${NC}"
    npm install
fi

# Start React frontend
npm start > ../frontend.log 2>&1 &
FRONTEND_PID=$!
echo -e "${GREEN}✅ Frontend started (PID: $FRONTEND_PID)${NC}"

# Save PIDs to file for kill script
echo "$BACKEND_PID" > ../app.pids
echo "$FRONTEND_PID" >> ../app.pids

echo -e "${GREEN}🎉 Application started successfully!${NC}"
echo -e "${BLUE}📱 Frontend: http://localhost:3000${NC}"
echo -e "${BLUE}🔧 Backend:  http://localhost:5527${NC}"
echo -e "${YELLOW}📝 Logs: backend.log and frontend.log${NC}"
echo -e "${YELLOW}🛑 Press Ctrl+C to stop both servers${NC}"

# Wait a moment for frontend to fully start, then open browser
sleep 5
echo -e "${BLUE}🌐 Opening browser...${NC}"
if command -v open >/dev/null 2>&1; then
    open http://localhost:3000
elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open http://localhost:3000
elif command -v start >/dev/null 2>&1; then
    start http://localhost:3000
else
    echo -e "${YELLOW}⚠️  Could not automatically open browser. Please navigate to http://localhost:3000${NC}"
fi

# Wait for processes to finish or be interrupted
wait