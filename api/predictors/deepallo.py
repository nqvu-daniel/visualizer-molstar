from .base import BasePredictor

class DeepAlloPredictor(BasePredictor):
    def predict(self, pdb_data, chain=None):
        """Placeholder implementation for DeepAllo predictor"""
        # Return error as requested - this will be caught by the gateway
        raise Exception("placeholder - error")
    
    def _format_residues(self, residue_list, chain):
        """Convert residue list to VMD format"""
        if chain:
            chain_str = f"chain {chain} and "
        else:
            chain_str = ""
        
        resids = " ".join(str(r) for r in residue_list)
        return f"{chain_str}resid {resids}"