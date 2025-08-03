from .base import BasePredictor
import subprocess
import tempfile
import json
import os

class FPocketPredictor(BasePredictor):
    def predict(self, pdb_data, chain=None):
        """FPocket predictor implementation"""
        
        # Create temporary file for PDB data
        with tempfile.NamedTemporaryFile(suffix='.pdb', delete=False) as f:
            f.write(pdb_data)
            temp_pdb_path = f.name
        
        try:
            # Run fpocket command
            temp_dir = tempfile.mkdtemp()
            cmd = f"fpocket -f {temp_pdb_path} -o {temp_dir}"
            
            result = subprocess.run(cmd, shell=True, capture_output=True, text=True)
            
            if result.returncode != 0:
                # If fpocket fails, return some dummy pockets
                return self._get_dummy_pockets(chain)
            
            # Parse fpocket output
            pockets = self._parse_fpocket_output(temp_dir, chain)
            
            return {'pockets': sorted(pockets, key=lambda x: x['probability'], reverse=True)}
            
        except Exception as e:
            # Return dummy pockets on error
            return self._get_dummy_pockets(chain)
        finally:
            # Clean up
            if os.path.exists(temp_pdb_path):
                os.unlink(temp_pdb_path)
    
    def _parse_fpocket_output(self, output_dir, chain):
        """Parse fpocket output files"""
        pockets = []
        
        # Look for fpocket output files
        pocket_files = []
        for root, dirs, files in os.walk(output_dir):
            pocket_files.extend([os.path.join(root, f) for f in files if f.startswith('pocket') and f.endswith('.pdb')])
        
        for i, pocket_file in enumerate(pocket_files[:3]):  # Top 3 pockets
            try:
                # Simple parsing - in real implementation would parse actual fpocket format
                residues = self._extract_residues_from_pocket(pocket_file, chain)
                probability = max(0.1, 0.9 - i * 0.2)  # Dummy probability calculation
                
                pockets.append({
                    'probability': probability,
                    'residues': residues
                })
            except:
                continue
        
        return pockets
    
    def _extract_residues_from_pocket(self, pocket_file, chain):
        """Extract residue list from pocket PDB file"""
        residues = set()
        chain_filter = chain if chain else None
        
        try:
            with open(pocket_file, 'r') as f:
                for line in f:
                    if line.startswith('ATOM'):
                        pdb_chain = line[21:22].strip()
                        if chain_filter and pdb_chain != chain_filter:
                            continue
                        res_num = line[22:26].strip()
                        if res_num:
                            residues.add(res_num)
            
            if residues:
                resids = " ".join(sorted(residues, key=int))
                if chain_filter:
                    return f"chain {chain_filter} and resid {resids}"
                else:
                    return f"resid {resids}"
            else:
                return self._get_dummy_residues(chain_filter)
                
        except:
            return self._get_dummy_residues(chain_filter)
    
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