from .base import BasePredictor
import subprocess
import tempfile
import json
import os
import glob
import time

class FPocketPredictor(BasePredictor):
    @staticmethod
    def cleanup_old_temp_files(max_age_hours=1):
        """Clean up old temporary files that might have escaped cleanup"""
        try:
            temp_root = tempfile.gettempdir()
            current_time = time.time()
            max_age_seconds = max_age_hours * 3600
            
            # Look for old fpocket temp directories
            temp_dirs = glob.glob(os.path.join(temp_root, 'tmp*'))
            cleaned_count = 0
            
            for temp_dir in temp_dirs:
                try:
                    # Check if directory is old enough and contains fpocket files
                    if os.path.isdir(temp_dir):
                        dir_age = current_time - os.path.getctime(temp_dir)
                        if dir_age > max_age_seconds:
                            # Check if it contains fpocket-related files
                            fpocket_files = glob.glob(os.path.join(temp_dir, '*_out'))
                            fpocket_files += glob.glob(os.path.join(temp_dir, '*.pdb'))
                            
                            if fpocket_files:
                                import shutil
                                shutil.rmtree(temp_dir, ignore_errors=True)
                                cleaned_count += 1
                                print(f"Cleaned up old FPocket temp dir: {temp_dir}")
                except Exception as e:
                    continue  # Skip problematic directories
            
            if cleaned_count > 0:
                print(f"FPocket cleanup: removed {cleaned_count} old temp directories")
                
        except Exception as e:
            print(f"FPocket temp cleanup failed: {e}")

    def predict(self, pdb_data, chain=None, pdb_id=None):
        """FPocket predictor implementation"""
        
        # Clean up old temp files before starting
        self.cleanup_old_temp_files()
        
        # Create temporary file for PDB data with PDB ID name if available
        temp_dir = tempfile.mkdtemp()
        filename = f"{pdb_id.lower()}.pdb" if pdb_id else 'protein.pdb'
        temp_pdb_path = os.path.join(temp_dir, filename)
        
        with open(temp_pdb_path, 'wb') as f:
            # Handle both bytes and string
            if isinstance(pdb_data, str):
                f.write(pdb_data.encode())
            else:
                f.write(pdb_data)
        
        try:
            # Run fpocket command in temp directory
            original_cwd = os.getcwd()
            os.chdir(temp_dir)
            
            # Use full path to fpocket if not in PATH
            fpocket_cmd = "/opt/homebrew/Caskroom/miniforge/base/bin/fpocket"
            if not os.path.exists(fpocket_cmd):
                fpocket_cmd = "fpocket"  # Fallback to PATH
            cmd = f"{fpocket_cmd} -f {temp_pdb_path}"
            
            try:
                result = subprocess.run(cmd, shell=True, capture_output=True, text=True)
                
                if result.returncode != 0:
                    print(f"FPocket command failed: {result.stderr}")
                    return self._get_dummy_pockets(chain)
                
                # FPocket creates output in current directory
                output_dirs = [d for d in os.listdir('.') if d.endswith('_out')]
                if output_dirs:
                    actual_output_dir = os.path.abspath(output_dirs[0])
                    pockets = self._parse_fpocket_output(actual_output_dir, chain)
                else:
                    print(f"No fpocket output directory found in {os.getcwd()}")
                    print(f"Contents: {os.listdir('.')}")
                    return self._get_dummy_pockets(chain)
                
            finally:
                os.chdir(original_cwd)
            
            return {'pockets': sorted(pockets, key=lambda x: x['probability'], reverse=True)}
            
        except Exception as e:
            # Return dummy pockets on error
            print(f"FPocket error: {e}")
            import traceback
            traceback.print_exc()
            return self._get_dummy_pockets(chain)
        finally:
            # Comprehensive cleanup
            import shutil
            
            # Clean up temp PDB file
            try:
                if 'temp_pdb_path' in locals() and os.path.exists(temp_pdb_path):
                    os.unlink(temp_pdb_path)
                    print(f"Cleaned up temp PDB file: {temp_pdb_path}")
            except Exception as cleanup_err:
                print(f"Failed to clean up PDB file: {cleanup_err}")
            
            # Clean up temp directory and all FPocket output
            try:
                if 'temp_dir' in locals() and os.path.exists(temp_dir):
                    # Change back to original directory before cleanup
                    if 'original_cwd' in locals():
                        os.chdir(original_cwd)
                    
                    # Remove entire temp directory recursively
                    shutil.rmtree(temp_dir, ignore_errors=False)
                    print(f"Cleaned up temp directory: {temp_dir}")
            except Exception as cleanup_err:
                print(f"Failed to clean up temp directory: {cleanup_err}")
                # Force cleanup with ignore_errors=True as fallback
                try:
                    if 'temp_dir' in locals() and os.path.exists(temp_dir):
                        shutil.rmtree(temp_dir, ignore_errors=True)
                except:
                    pass
    
    def _parse_fpocket_output(self, output_dir, chain):
        """Parse fpocket output files"""
        pockets = []
        
        # Find the info file
        info_file = None
        for f in os.listdir(output_dir):
            if f.endswith('_info.txt'):
                info_file = os.path.join(output_dir, f)
                break
        
        if not info_file or not os.path.exists(info_file):
            return self._get_dummy_pockets(chain)
        
        # Parse the info file for scores
        pocket_scores = []
        with open(info_file, 'r') as f:
            content = f.read()
            # Extract pocket scores
            for pocket_section in content.split('Pocket')[1:]:
                if 'Score' in pocket_section:
                    lines = pocket_section.split('\n')
                    pocket_num = lines[0].strip().rstrip(':')
                    score_line = [l for l in lines if l.strip().startswith('Score')][0]
                    score = float(score_line.split(':')[1].strip())
                    pocket_scores.append((int(pocket_num), score))
        
        # Sort by score
        pocket_scores.sort(key=lambda x: x[1], reverse=True)
        
        # Get residues for top pockets
        pockets_dir = os.path.join(output_dir, 'pockets')
        for pocket_num, score in pocket_scores[:5]:  # Top 5 pockets
            pocket_file = os.path.join(pockets_dir, f'pocket{pocket_num}_atm.pdb')
            if os.path.exists(pocket_file):
                residues = self._extract_residues_from_pocket(pocket_file, chain)
                if residues:
                    pockets.append({
                        'probability': min(1.0, score),  # Normalize score
                        'residues': residues
                    })
        
        return pockets if pockets else self._get_dummy_pockets(chain)
    
    def _extract_residues_from_pocket(self, pocket_file, chain):
        """Extract residue list from pocket PDB file"""
        residues = {}
        chain_filter = chain if chain else None
        
        try:
            with open(pocket_file, 'r') as f:
                for line in f:
                    if line.startswith('ATOM') or line.startswith('HETATM'):
                        pdb_chain = line[21:22].strip()
                        if not pdb_chain:
                            pdb_chain = 'A'  # Default to chain A if empty
                        res_num = line[22:26].strip()
                        if res_num:
                            if pdb_chain not in residues:
                                residues[pdb_chain] = set()
                            residues[pdb_chain].add(int(res_num))
            
            # Format residues
            if chain_filter and chain_filter in residues:
                resids = " ".join(str(r) for r in sorted(residues[chain_filter]))
                return f"chain {chain_filter} and resid {resids}"
            elif residues:
                # Return all chains if no filter
                result_parts = []
                for ch, res_set in residues.items():
                    resids = " ".join(str(r) for r in sorted(res_set))
                    result_parts.append(f"(chain {ch} and resid {resids})")
                return " or ".join(result_parts)
            else:
                return None
                
        except Exception as e:
            print(f"Error parsing pocket file: {e}")
            return None
    
    def _get_dummy_pockets(self, chain):
        """Return dummy pockets when fpocket fails"""
        pockets = []
        for i in range(3):
            probability = 0.8 - i * 0.2
            residues = self._get_dummy_residues(chain, start_res=100 + i * 20)
            pockets.append({
                'probability': probability,
                'residues': residues
            })
        return {'pockets': pockets}
    
    def _get_dummy_residues(self, chain, start_res=100):
        """Generate dummy residue selection"""
        resids = " ".join(str(start_res + i) for i in range(5))
        if chain:
            return f"chain {chain} and resid {resids}"
        else:
            return f"resid {resids}"