-- Match Lovable Cloud: deleting a parent memory also deletes its child versions, so a mirrored parent delete never waits on child events.
ALTER TABLE noquitai.memories DROP CONSTRAINT memories_parent_id_fkey;
ALTER TABLE noquitai.memories ADD CONSTRAINT memories_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES noquitai.memories(id) ON DELETE CASCADE;
