#!/bin/bash

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}🛑 Stopping Visualizer Molstar Application${NC}"
echo -e "${YELLOW}=========================================${NC}"

# Function to kill process by PID
kill_process() {
    local pid=$1
    local name=$2
    
    if kill -0 $pid 2>/dev/null; then
        echo -e "${YELLOW}🔥 Stopping $name (PID: $pid)...${NC}"
        kill $pid
        
        # Wait up to 5 seconds for graceful shutdown
        for i in {1..5}; do
            if ! kill -0 $pid 2>/dev/null; then
                echo -e "${GREEN}✅ $name stopped gracefully${NC}"
                return 0
            fi
            sleep 1
        done
        
        # Force kill if still running
        echo -e "${RED}⚡ Force killing $name...${NC}"
        kill -9 $pid 2>/dev/null
        echo -e "${GREEN}✅ $name force stopped${NC}"
    else
        echo -e "${YELLOW}⚠️  $name (PID: $pid) was not running${NC}"
    fi
}

# Kill processes by PID file if it exists
if [ -f "app.pids" ]; then
    echo -e "${BLUE}📋 Reading process IDs from app.pids...${NC}"
    while IFS= read -r pid; do
        if [ ! -z "$pid" ]; then
            # Determine process name
            if ps -p $pid -o comm= | grep -q flask; then
                kill_process $pid "Backend (Flask)"
            elif ps -p $pid -o comm= | grep -q node; then
                kill_process $pid "Frontend (React)"
            else
                kill_process $pid "Process"
            fi
        fi
    done < app.pids
    
    # Remove PID file
    rm app.pids
    echo -e "${GREEN}🗑️  Removed app.pids file${NC}"
else
    echo -e "${YELLOW}⚠️  No app.pids file found, trying alternative methods...${NC}"
fi

# Fallback: Kill by process name/pattern
echo -e "${BLUE}🔍 Searching for remaining processes...${NC}"

# Kill Flask processes (both flask run and python gateway.py)
FLASK_PIDS=$(pgrep -f "flask run")
GATEWAY_PIDS=$(pgrep -f "python.*gateway\.py")
if [ ! -z "$FLASK_PIDS" ]; then
    echo -e "${YELLOW}🔥 Found Flask processes: $FLASK_PIDS${NC}"
    echo $FLASK_PIDS | xargs kill 2>/dev/null
    echo -e "${GREEN}✅ Flask processes stopped${NC}"
fi
if [ ! -z "$GATEWAY_PIDS" ]; then
    echo -e "${YELLOW}🔥 Found Gateway processes: $GATEWAY_PIDS${NC}"
    echo $GATEWAY_PIDS | xargs kill 2>/dev/null
    echo -e "${GREEN}✅ Gateway processes stopped${NC}"
fi

# Kill React processes
REACT_PIDS=$(pgrep -f "react-scripts start")
if [ ! -z "$REACT_PIDS" ]; then
    echo -e "${YELLOW}🔥 Found React processes: $REACT_PIDS${NC}"
    echo $REACT_PIDS | xargs kill 2>/dev/null
    echo -e "${GREEN}✅ React processes stopped${NC}"
fi

# Kill any npm start processes
NPM_PIDS=$(pgrep -f "npm start")
if [ ! -z "$NPM_PIDS" ]; then
    echo -e "${YELLOW}🔥 Found npm processes: $NPM_PIDS${NC}"
    echo $NPM_PIDS | xargs kill 2>/dev/null
    echo -e "${GREEN}✅ npm processes stopped${NC}"
fi

# Clean up log files if they exist
if [ -f "backend.log" ]; then
    echo -e "${BLUE}🗑️  Cleaning up backend.log${NC}"
    rm backend.log
fi

if [ -f "frontend.log" ]; then
    echo -e "${BLUE}🗑️  Cleaning up frontend.log${NC}"
    rm frontend.log
fi

echo -e "${GREEN}🎉 All processes stopped and cleaned up!${NC}"

# Check if any processes are still running
REMAINING=$(pgrep -f "(flask run|python.*gateway\.py|react-scripts start|npm start)" | wc -l)
if [ $REMAINING -gt 0 ]; then
    echo -e "${RED}⚠️  Warning: $REMAINING related processes may still be running${NC}"
    echo -e "${YELLOW}💡 You can check with: ps aux | grep -E '(flask|gateway|react-scripts|npm)'${NC}"
else
    echo -e "${GREEN}✨ All clear! No related processes found.${NC}"
fi