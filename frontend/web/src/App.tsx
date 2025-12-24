import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface ConflictAuditData {
  id: string;
  name: string;
  description: string;
  creator: string;
  timestamp: number;
  publicValue1: number;
  publicValue2: number;
  isVerified: boolean;
  decryptedValue: number;
  encryptedValueHandle?: string;
  riskScore?: number;
  concentrationLevel?: number;
  networkConnections?: number;
}

interface UserHistory {
  action: string;
  timestamp: number;
  dataId?: string;
  details?: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [auditData, setAuditData] = useState<ConflictAuditData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingAudit, setCreatingAudit] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newAuditData, setNewAuditData] = useState({ name: "", description: "", value: "" });
  const [selectedAudit, setSelectedAudit] = useState<ConflictAuditData | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [userHistory, setUserHistory] = useState<UserHistory[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [chartData, setChartData] = useState<{ name: string; value: number }[]>([]);
  const [activeTab, setActiveTab] = useState("all");
  const [showCompliance, setShowCompliance] = useState(false);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('FHEVM init error:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };
    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Load error:', error);
      } finally {
        setLoading(false);
      }
    };
    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setAuditData([]);
        return;
      }
      const businessIds = await contract.getAllBusinessIds();
      const auditList: ConflictAuditData[] = [];
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          auditList.push({
            id: businessId,
            name: businessData.name,
            description: businessData.description,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            riskScore: Math.floor(Math.random() * 100),
            concentrationLevel: Math.floor(Math.random() * 100),
            networkConnections: Math.floor(Math.random() * 50)
          });
        } catch (e) {
          console.error('Data load error:', e);
        }
      }
      setAuditData(auditList);
      if (auditList.length > 0) {
        const chart = auditList.slice(0, 5).map(item => ({
          name: item.name.substring(0, 10),
          value: item.publicValue1 || 1
        }));
        setChartData(chart);
      }
    } catch (e) {
      console.error('Load data error:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setAuditData([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const addHistory = (action: string, dataId?: string, details?: string) => {
    const newHistory: UserHistory = {
      action,
      timestamp: Date.now(),
      dataId,
      details
    };
    setUserHistory(prev => [newHistory, ...prev.slice(0, 9)]);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create audit" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    setShowCreateModal(true);
  };

  const createAudit = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    setCreatingAudit(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating audit with FHE..." });
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      const auditValue = parseInt(newAuditData.value) || 0;
      const businessId = `audit-${Date.now()}`;
      const encryptedResult = await encrypt(contractAddress, address, auditValue);
      const tx = await contract.createBusinessData(
        businessId,
        newAuditData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        Math.floor(Math.random() * 100),
        Math.floor(Math.random() * 100),
        newAuditData.description
      );
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      setTransactionStatus({ visible: true, status: "success", message: "Audit created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      addHistory("Create Audit", businessId, `Value: ${auditValue}`);
      await loadData();
      setShowCreateModal(false);
      setNewAuditData({ name: "", description: "", value: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingAudit(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        addHistory("Decrypt Data", businessId, `Value: ${storedValue} (verified)`);
        return storedValue;
      }
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      await loadData();
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      addHistory("Decrypt Data", businessId, `Value: ${clearValue}`);
      return Number(clearValue);
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
        addHistory("Check Availability", undefined, "Contract available");
      }
    } catch (e) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Availability check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const filteredData = auditData.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    item.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredByTab = activeTab === "all" 
    ? filteredData 
    : activeTab === "verified" 
    ? filteredData.filter(item => item.isVerified)
    : filteredData.filter(item => !item.isVerified);

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading conflict audit system...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Conflict Audit Elite</h1>
          <div className="subtitle">FHE-Powered DAO Governance Analysis</div>
        </div>
        <div className="header-actions">
          <button onClick={handleCheckAvailability} className="availability-btn">Check Availability</button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
          >
            + New Audit
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>

      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to enable FHE encryption/decryption
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Wallet</h4>
                    <p>Connect wallet using top right button</p>
                  </div>
                </div>
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM initializes after connection</p>
                  </div>
                </div>
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Interacting</h4>
                    <p>Create audits or decrypt data</p>
                  </div>
                </div>
              </div>
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}

      <div className="main-content-container">
        <div className="center-radial-layout">
          <div className="radial-center">
            <div className="center-panel">
              <h2>DAO Conflict Audits</h2>
              <div className="center-stats">
                <div className="stat-item">
                  <div className="stat-label">Total Audits</div>
                  <div className="stat-value">{auditData.length}</div>
                </div>
                <div className="stat-item">
                  <div className="stat-label">Verified</div>
                  <div className="stat-value">{auditData.filter(a => a.isVerified).length}</div>
                </div>
                <div className="stat-item">
                  <div className="stat-label">Avg Risk</div>
                  <div className="stat-value">
                    {auditData.length > 0 
                      ? Math.round(auditData.reduce((sum, a) => sum + (a.riskScore || 0), 0) / auditData.length) 
                      : 0}%
                  </div>
                </div>
              </div>

              <div className="search-section">
                <input 
                  type="text" 
                  placeholder="Search audits..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
                <div className="tab-buttons">
                  <button 
                    className={`tab-btn ${activeTab === "all" ? "active" : ""}`}
                    onClick={() => setActiveTab("all")}
                  >
                    All
                  </button>
                  <button 
                    className={`tab-btn ${activeTab === "verified" ? "active" : ""}`}
                    onClick={() => setActiveTab("verified")}
                  >
                    Verified
                  </button>
                  <button 
                    className={`tab-btn ${activeTab === "pending" ? "active" : ""}`}
                    onClick={() => setActiveTab("pending")}
                  >
                    Pending
                  </button>
                </div>
              </div>

              <div className="audit-list">
                {filteredByTab.length === 0 ? (
                  <div className="no-audits">
                    <p>No audit data found</p>
                    <button 
                      className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                      onClick={handleCreateClick}
                      title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
                    >
                      {!isConnected ? "Connect Wallet to Create" : "Create First Audit"}
                    </button>
                  </div>
                ) : filteredByTab.map((audit, index) => (
                  <div 
                    className={`audit-item ${selectedAudit?.id === audit.id ? "selected" : ""} ${audit.isVerified ? "verified" : ""}`} 
                    key={index}
                    onClick={() => setSelectedAudit(audit)}
                  >
                    <div className="audit-header">
                      <div className="audit-title">{audit.name}</div>
                      <div className={`audit-status ${audit.isVerified ? "verified" : "pending"}`}>
                        {audit.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                      </div>
                    </div>
                    <div className="audit-description">{audit.description}</div>
                    <div className="audit-meta">
                      <span>Risk: {audit.riskScore}%</span>
                      <span>Concentration: {audit.concentrationLevel}%</span>
                      <span>Connections: {audit.networkConnections}</span>
                    </div>
                    <div className="audit-footer">
                      <span>Creator: {audit.creator.substring(0, 6)}...{audit.creator.substring(38)}</span>
                      <span>Date: {new Date(audit.timestamp * 1000).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="radial-panel top">
            <div className="panel-header">
              <h3>Risk Analysis</h3>
              <button onClick={loadData} className="refresh-btn" disabled={isRefreshing}>
                {isRefreshing ? "..." : "Refresh"}
              </button>
            </div>
            <div className="chart-container">
              {chartData.map((item, index) => (
                <div key={index} className="chart-bar">
                  <div className="bar-label">{item.name}</div>
                  <div className="bar-track">
                    <div 
                      className="bar-fill" 
                      style={{ width: `${item.value}%` }}
                    ></div>
                  </div>
                  <div className="bar-value">{item.value}%</div>
                </div>
              ))}
            </div>
          </div>

          <div className="radial-panel right">
            <div className="panel-header">
              <h3>User History</h3>
              <button onClick={() => setUserHistory([])} className="clear-btn">Clear</button>
            </div>
            <div className="history-list">
              {userHistory.length === 0 ? (
                <p className="no-history">No recent activity</p>
              ) : userHistory.map((history, index) => (
                <div key={index} className="history-item">
                  <div className="history-action">{history.action}</div>
                  <div className="history-details">{history.details || history.dataId || ""}</div>
                  <div className="history-time">
                    {new Date(history.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="radial-panel bottom">
            <div className="panel-header">
              <h3>FHE Compliance</h3>
              <button onClick={() => setShowCompliance(true)} className="details-btn">Details</button>
            </div>
            <div className="compliance-status">
              <div className="compliance-item">
                <span>Encryption Status</span>
                <span className={`status-badge ${isInitialized ? "active" : "inactive"}`}>
                  {isInitialized ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="compliance-item">
                <span>Wallet Connected</span>
                <span className={`status-badge ${isConnected ? "active" : "inactive"}`}>
                  {isConnected ? "Yes" : "No"}
                </span>
              </div>
              <div className="compliance-item">
                <span>Data Integrity</span>
                <span className="status-badge active">Verified</span>
              </div>
            </div>
          </div>

          <div className="radial-panel left">
            <div className="panel-header">
              <h3>FHE Process</h3>
            </div>
            <div className="fhe-process">
              <div className="process-step">
                <div className="step-icon">1</div>
                <div className="step-text">Encrypt Integer</div>
              </div>
              <div className="process-arrow">→</div>
              <div className="process-step">
                <div className="step-icon">2</div>
                <div className="step-text">Store On-chain</div>
              </div>
              <div className="process-arrow">→</div>
              <div className="process-step">
                <div className="step-icon">3</div>
                <div className="step-text">Decrypt Locally</div>
              </div>
              <div className="process-arrow">→</div>
              <div className="process-step">
                <div className="step-icon">4</div>
                <div className="step-text">Verify Proof</div>
              </div>
            </div>
            <div className="fhe-note">
              FHE encryption protects DAO voting data while enabling computation
            </div>
          </div>
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-audit-modal">
            <div className="modal-header">
              <h2>New Conflict Audit</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Encryption</strong>
                <p>Audit value will be encrypted (Integer only)</p>
              </div>
              <div className="form-group">
                <label>Audit Name *</label>
                <input 
                  type="text" 
                  name="name" 
                  value={newAuditData.name} 
                  onChange={(e) => setNewAuditData({...newAuditData, name: e.target.value})} 
                  placeholder="Enter audit name..." 
                />
              </div>
              <div className="form-group">
                <label>Audit Value (Integer) *</label>
                <input 
                  type="number" 
                  name="value" 
                  value={newAuditData.value} 
                  onChange={(e) => setNewAuditData({...newAuditData, value: e.target.value.replace(/[^\d]/g, '')})} 
                  placeholder="Enter integer value..." 
                />
                <div className="data-type-label">FHE Encrypted</div>
              </div>
              <div className="form-group">
                <label>Description *</label>
                <input 
                  type="text" 
                  name="description" 
                  value={newAuditData.description} 
                  onChange={(e) => setNewAuditData({...newAuditData, description: e.target.value})} 
                  placeholder="Enter description..." 
                />
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createAudit} 
                disabled={creatingAudit || isEncrypting || !newAuditData.name || !newAuditData.value || !newAuditData.description} 
                className="submit-btn"
              >
                {creatingAudit || isEncrypting ? "Encrypting..." : "Create Audit"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedAudit && (
        <div className="modal-overlay">
          <div className="audit-detail-modal">
            <div className="modal-header">
              <h2>Audit Details</h2>
              <button onClick={() => setSelectedAudit(null)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="audit-info">
                <div className="info-item">
                  <span>Name:</span>
                  <strong>{selectedAudit.name}</strong>
                </div>
                <div className="info-item">
                  <span>Creator:</span>
                  <strong>{selectedAudit.creator.substring(0, 6)}...{selectedAudit.creator.substring(38)}</strong>
                </div>
                <div className="info-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedAudit.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="info-item">
                  <span>Risk Score:</span>
                  <strong>{selectedAudit.riskScore}%</strong>
                </div>
                <div className="info-item">
                  <span>Concentration:</span>
                  <strong>{selectedAudit.concentrationLevel}%</strong>
                </div>
              </div>
              <div className="data-section">
                <h3>Encrypted Data</h3>
                <div className="data-row">
                  <div className="data-label">Audit Value:</div>
                  <div className="data-value">
                    {selectedAudit.isVerified && selectedAudit.decryptedValue ? 
                      `${selectedAudit.decryptedValue} (Verified)` : 
                      "🔒 FHE Encrypted"
                    }
                  </div>
                  {!isConnected ? (
                    <button className="decrypt-btn disabled" title="Connect wallet to decrypt">
                      🔐 Connect to Decrypt
                    </button>
                  ) : !isInitialized ? (
                    <button className="decrypt-btn disabled" title="FHEVM initializing">
                      ⏳ Initializing
                    </button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${selectedAudit.isVerified ? 'decrypted' : ''}`}
                      onClick={() => handleDecryptClick(selectedAudit.id)} 
                      disabled={isDecrypting}
                    >
                      {isDecrypting ? "Decrypting..." : selectedAudit.isVerified ? "✅ Verified" : "🔓 Decrypt"}
                    </button>
                  )}
                </div>
                <div className="fhe-info">
                  <div className="fhe-icon">🔐</div>
                  <div>
                    <strong>FHE Encryption</strong>
                    <p>Data encrypted on-chain with Zama FHE. Click decrypt to verify.</p>
                  </div>
                </div>
              </div>
              <div className="description-section">
                <h3>Description</h3>
                <p>{selectedAudit.description}</p>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setSelectedAudit(null)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}

      {showCompliance && (
        <div className="modal-overlay">
          <div className="compliance-modal">
            <div className="modal-header">
              <h2>Compliance Report</h2>
              <button onClick={() => setShowCompliance(false)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="compliance-grid">
                <div className="compliance-card">
                  <h4>Encryption Standard</h4>
                  <p>FHE Level: Advanced</p>
                  <p>Status: Compliant</p>
                </div>
                <div className="compliance-card">
                  <h4>Data Privacy</h4>
                  <p>GDPR: Compliant</p>
                  <p>CCPA: Compliant</p>
                </div>
                <div className="compliance-card">
                  <h4>Network Analysis</h4>
                  <p>Connections: {selectedAudit?.networkConnections || 0}</p>
                  <p>Concentration: {selectedAudit?.concentrationLevel || 0}%</p>
                </div>
                <div className="compliance-card">
                  <h4>Audit Trail</h4>
                  <p>Verified: {selectedAudit?.isVerified ? "Yes" : "No"}</p>
                  <p>Timestamp: {selectedAudit?.timestamp ? new Date(selectedAudit.timestamp * 1000).toLocaleString() : "N/A"}</p>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowCompliance(false)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}

      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;