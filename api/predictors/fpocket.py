"""
Refactored FPocket predictor with proper OOP design and separation of concerns.
"""

import subprocess
import tempfile
import json
import os
import glob
import time
import shutil
from typing import Dict, List, Optional, Tuple, Any
from dataclasses import dataclass
from contextlib import contextmanager

from .base import BasePredictor
from config import predictor_config
from exceptions import FPocketError, PredictorTimeoutError


@dataclass
class FPocketConfig:
    """Configuration for FPocket predictor."""
    
    # FPocket executable paths (in order of preference)
    executable_paths: List[str] = None
    timeout_seconds: int = None
    max_pockets: int = None
    temp_cleanup_hours: int = None
    
    def __post_init__(self):
        """Initialize default values from configuration."""
        if self.executable_paths is None:
            self.executable_paths = [
                "/opt/homebrew/Caskroom/miniforge/base/bin/fpocket",
                "/usr/local/bin/fpocket",
                "fpocket"  # Fallback to PATH
            ]
        
        if self.timeout_seconds is None:
            self.timeout_seconds = predictor_config.FPOCKET_TIMEOUT
            
        if self.max_pockets is None:
            self.max_pockets = predictor_config.FPOCKET_MAX_POCKETS
            
        if self.temp_cleanup_hours is None:
            self.temp_cleanup_hours = 1


@dataclass
class PocketResult:
    """Result for a single pocket prediction."""
    pocket_number: int
    score: float
    probability: float
    residues: str


class FPocketExecutor:
    """Handles FPocket command execution."""
    
    def __init__(self, config: FPocketConfig):
        """Initialize FPocket executor with configuration."""
        self.config = config
        self._fpocket_executable = None
    
    def find_fpocket_executable(self) -> str:
        """
        Find available FPocket executable.
        
        Returns:
            Path to FPocket executable
            
        Raises:
            FPocketError: If no executable found
        """
        if self._fpocket_executable:
            return self._fpocket_executable
        
        for path in self.config.executable_paths:
            if path == "fpocket" or os.path.exists(path):
                self._fpocket_executable = path
                return path
        
        raise FPocketError(
            "FPocket executable not found. Please install FPocket or update configuration.",
            command=f"Searched paths: {self.config.executable_paths}"
        )
    
    def execute_fpocket(self, pdb_file_path: str, work_directory: str) -> subprocess.CompletedProcess:
        """
        Execute FPocket command on PDB file.
        
        Args:
            pdb_file_path: Path to PDB file
            work_directory: Working directory for execution
            
        Returns:
            Completed process result
            
        Raises:
            FPocketError: If execution fails
            PredictorTimeoutError: If execution times out
        """
        executable = self.find_fpocket_executable()
        command = [executable, "-f", pdb_file_path]
        
        try:
            result = subprocess.run(
                command,
                cwd=work_directory,
                capture_output=True,
                text=True,
                timeout=self.config.timeout_seconds
            )
            
            if result.returncode != 0:
                raise FPocketError(
                    f"FPocket execution failed with return code {result.returncode}",
                    command=" ".join(command),
                    return_code=result.returncode,
                    stderr=result.stderr
                )
            
            return result
            
        except subprocess.TimeoutExpired:
            raise PredictorTimeoutError(
                "fpocket",
                self.config.timeout_seconds,
                "pocket detection"
            )
        except Exception as e:
            raise FPocketError(
                f"Failed to execute FPocket: {str(e)}",
                command=" ".join(command)
            )


class FPocketOutputParser:
    """Handles parsing of FPocket output files."""
    
    def __init__(self, config: FPocketConfig):
        """Initialize output parser with configuration."""
        self.config = config
    
    def parse_fpocket_results(self, output_directory: str, chain: Optional[str] = None) -> List[PocketResult]:
        """
        Parse FPocket output directory for pocket results.
        
        Args:
            output_directory: Path to FPocket output directory
            chain: Optional chain filter
            
        Returns:
            List of pocket results sorted by score
            
        Raises:
            FPocketError: If parsing fails
        """
        try:
            # Parse pocket scores from info file
            pocket_scores = self._parse_info_file(output_directory)
            
            if not pocket_scores:
                raise FPocketError("No pocket scores found in FPocket output")
            
            # Extract residues for each pocket
            results = []
            pockets_dir = os.path.join(output_directory, "pockets")
            
            for pocket_num, score in pocket_scores[:self.config.max_pockets]:
                try:
                    residues = self._extract_pocket_residues(pockets_dir, pocket_num, chain)
                    if residues:
                        results.append(PocketResult(
                            pocket_number=pocket_num,
                            score=score,
                            probability=min(1.0, score / 100.0),  # Normalize to 0-1
                            residues=residues
                        ))
                except Exception as e:
                    # Log error but continue with other pockets
                    print(f"Failed to process pocket {pocket_num}: {e}")
                    continue
            
            return sorted(results, key=lambda x: x.score, reverse=True)
            
        except Exception as e:
            raise FPocketError(f"Failed to parse FPocket output: {str(e)}")
    
    def _parse_info_file(self, output_directory: str) -> List[Tuple[int, float]]:
        """
        Parse FPocket info file for pocket scores.
        
        Args:
            output_directory: FPocket output directory
            
        Returns:
            List of (pocket_number, score) tuples
        """
        info_file = self._find_info_file(output_directory)
        if not info_file:
            return []
        
        pocket_scores = []
        try:
            with open(info_file, 'r') as f:
                content = f.read()
                
                # Parse pocket sections
                for pocket_section in content.split('Pocket')[1:]:
                    if 'Score' in pocket_section:
                        lines = pocket_section.split('\n')
                        
                        # Extract pocket number
                        pocket_line = lines[0].strip().rstrip(':')
                        pocket_num = int(pocket_line)
                        
                        # Extract score
                        score_lines = [l for l in lines if l.strip().startswith('Score')]
                        if score_lines:
                            score_text = score_lines[0].split(':')[1].strip()
                            score = float(score_text)
                            pocket_scores.append((pocket_num, score))
            
            return sorted(pocket_scores, key=lambda x: x[1], reverse=True)
            
        except (ValueError, IndexError, IOError) as e:
            raise FPocketError(f"Failed to parse info file {info_file}: {str(e)}")
    
    def _find_info_file(self, output_directory: str) -> Optional[str]:
        """Find the FPocket info file in output directory."""
        try:
            for filename in os.listdir(output_directory):
                if filename.endswith('_info.txt'):
                    return os.path.join(output_directory, filename)
        except OSError:
            pass
        return None
    
    def _extract_pocket_residues(self, pockets_dir: str, pocket_num: int, chain: Optional[str] = None) -> Optional[str]:
        """
        Extract residue selection string from pocket PDB file.
        
        Args:
            pockets_dir: Directory containing pocket PDB files
            pocket_num: Pocket number
            chain: Optional chain filter
            
        Returns:
            Residue selection string or None if extraction fails
        """
        pocket_file = os.path.join(pockets_dir, f"pocket{pocket_num}_atm.pdb")
        
        if not os.path.exists(pocket_file):
            return None
        
        try:
            residues = {}
            
            with open(pocket_file, 'r') as f:
                for line in f:
                    if line.startswith(('ATOM', 'HETATM')):
                        pdb_chain = line[21:22].strip() or 'A'
                        res_num_str = line[22:26].strip()
                        
                        if res_num_str.isdigit():
                            res_num = int(res_num_str)
                            if pdb_chain not in residues:
                                residues[pdb_chain] = set()
                            residues[pdb_chain].add(res_num)
            
            # Format residue selection
            return self._format_residue_selection(residues, chain)
            
        except (IOError, ValueError) as e:
            print(f"Error parsing pocket file {pocket_file}: {e}")
            return None
    
    def _format_residue_selection(self, residues: Dict[str, set], chain_filter: Optional[str] = None) -> Optional[str]:
        """Format residue dictionary into selection string."""
        if not residues:
            return None
        
        if chain_filter and chain_filter in residues:
            # Single chain selection
            resids = " ".join(str(r) for r in sorted(residues[chain_filter]))
            return f"chain {chain_filter} and resid {resids}"
        elif residues:
            # Multi-chain selection
            parts = []
            for chain, res_set in residues.items():
                resids = " ".join(str(r) for r in sorted(res_set))
                parts.append(f"(chain {chain} and resid {resids})")
            return " or ".join(parts)
        
        return None


class FPocketFileManager:
    """Handles file operations and cleanup for FPocket."""
    
    @staticmethod
    def cleanup_old_temp_files(max_age_hours: int = 1) -> int:
        """
        Clean up old FPocket temporary files.
        
        Args:
            max_age_hours: Maximum age of files to keep
            
        Returns:
            Number of directories cleaned up
        """
        try:
            temp_root = tempfile.gettempdir()
            current_time = time.time()
            max_age_seconds = max_age_hours * 3600
            cleaned_count = 0
            
            # Look for old temp directories containing FPocket files
            temp_dirs = glob.glob(os.path.join(temp_root, 'tmp*'))
            
            for temp_dir in temp_dirs:
                try:
                    if not os.path.isdir(temp_dir):
                        continue
                    
                    dir_age = current_time - os.path.getctime(temp_dir)
                    if dir_age <= max_age_seconds:
                        continue
                    
                    # Check for FPocket-related files
                    fpocket_files = glob.glob(os.path.join(temp_dir, '*_out'))
                    fpocket_files += glob.glob(os.path.join(temp_dir, '*.pdb'))
                    
                    if fpocket_files:
                        shutil.rmtree(temp_dir, ignore_errors=True)
                        cleaned_count += 1
                        
                except Exception:
                    continue  # Skip problematic directories
            
            return cleaned_count
            
        except Exception as e:
            print(f"FPocket cleanup failed: {e}")
            return 0
    
    @contextmanager
    def create_work_environment(self, pdb_data: bytes, pdb_id: Optional[str] = None):
        """
        Create temporary work environment for FPocket.
        
        Args:
            pdb_data: PDB file content
            pdb_id: Optional PDB ID for file naming
            
        Yields:
            Tuple of (temp_directory, pdb_file_path)
        """
        temp_dir = tempfile.mkdtemp()
        filename = f"{pdb_id.lower()}.pdb" if pdb_id else "protein.pdb"
        pdb_file_path = os.path.join(temp_dir, filename)
        
        try:
            # Write PDB data to temporary file
            with open(pdb_file_path, 'wb') as f:
                if isinstance(pdb_data, str):
                    f.write(pdb_data.encode('utf-8'))
                else:
                    f.write(pdb_data)
            
            yield temp_dir, pdb_file_path
            
        finally:
            # Comprehensive cleanup
            try:
                shutil.rmtree(temp_dir, ignore_errors=True)
            except Exception as e:
                print(f"Failed to clean up temp directory {temp_dir}: {e}")




class FPocketPredictor(BasePredictor):
    """Refactored FPocket predictor with clean OOP design."""
    
    def __init__(self, config: Optional[FPocketConfig] = None):
        """Initialize FPocket predictor with configuration."""
        self.config = config or FPocketConfig()
        self.executor = FPocketExecutor(self.config)
        self.parser = FPocketOutputParser(self.config)
        self.file_manager = FPocketFileManager()
    
    def predict(self, pdb_data: bytes, chain: Optional[str] = None, pdb_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Predict allosteric sites using FPocket.
        
        Args:
            pdb_data: PDB file content as bytes
            chain: Optional chain identifier
            pdb_id: Optional PDB ID for naming
            
        Returns:
            Dictionary containing pocket predictions
            
        Raises:
            FPocketError: If FPocket execution or parsing fails
            PredictorTimeoutError: If FPocket times out
        """
        # Clean up old temporary files
        cleaned_count = self.file_manager.cleanup_old_temp_files(self.config.temp_cleanup_hours)
        if cleaned_count > 0:
            print(f"Cleaned up {cleaned_count} old FPocket temp directories")
        
        return self._run_fpocket_prediction(pdb_data, chain, pdb_id)
    
    def _run_fpocket_prediction(self, pdb_data: bytes, chain: Optional[str] = None, 
                               pdb_id: Optional[str] = None) -> Dict[str, Any]:
        """Run the actual FPocket prediction workflow."""
        with self.file_manager.create_work_environment(pdb_data, pdb_id) as (work_dir, pdb_file):
            # Execute FPocket
            result = self.executor.execute_fpocket(pdb_file, work_dir)
            
            # Find output directory
            output_dir = self._find_fpocket_output_dir(work_dir)
            if not output_dir:
                raise FPocketError("FPocket output directory not found")
            
            # Parse results
            pocket_results = self.parser.parse_fpocket_results(output_dir, chain)
            
            if not pocket_results:
                raise FPocketError("No valid pockets found in FPocket output")
            
            # Convert to expected format
            pockets = [
                {
                    'probability': pocket.probability,
                    'residues': pocket.residues
                }
                for pocket in pocket_results
            ]
            
            return {'pockets': pockets}
    
    def _find_fpocket_output_dir(self, work_dir: str) -> Optional[str]:
        """Find FPocket output directory in work directory."""
        try:
            for item in os.listdir(work_dir):
                if item.endswith('_out') and os.path.isdir(os.path.join(work_dir, item)):
                    return os.path.join(work_dir, item)
        except OSError:
            pass
        return None